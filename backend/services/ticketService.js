import crypto from 'crypto';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';

const getQrSecret = () =>
  process.env.QR_TOKEN_SECRET || process.env.JWT_SECRET || 'imovies_qr_fallback_secret';

/**
 * Generates an opaque HMAC-SHA256 signed QR token containing NO private user or payment data.
 * Format: IMV1.<bookingId>.<hmacHex>
 */
export const createQrToken = (bookingId) => {
  const idStr = String(bookingId);
  const sig = crypto
    .createHmac('sha256', getQrSecret())
    .update(idStr)
    .digest('hex')
    .slice(0, 24);
  return `IMV1.${idStr}.${sig}`;
};

export const verifyQrToken = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'IMV1') return null;

  const [, bookingId, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getQrSecret())
    .update(bookingId)
    .digest('hex')
    .slice(0, 24);

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(providedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return bookingId;
};

export const generateQrDataUrl = async (qrToken) => {
  return QRCode.toDataURL(qrToken, {
    width: 260,
    margin: 2,
    color: { dark: '#090b10', light: '#ffffff' },
  });
};

export const generateQrPngBuffer = async (qrToken) => {
  return QRCode.toBuffer(qrToken, {
    width: 220,
    margin: 2,
  });
};

const fetchImageBufferWithTimeout = async (url, timeoutMs = 3500) => {
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Generates a styled PDF e-ticket using PDFKit with IMovies branding, movie poster,
 * theatre/screen/show details, seats, amount, booking reference, and QR code.
 */
export const generateTicketPdfBuffer = async (booking) => {
  const qrToken = booking.qrToken || createQrToken(booking._id);
  const [qrBuffer, posterBuffer] = await Promise.all([
    generateQrPngBuffer(qrToken),
    fetchImageBufferWithTimeout(booking.showId?.movieId?.posterUrl),
  ]);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header Banner
    doc.rect(0, 0, doc.page.width, 92).fill('#090b10');
    doc.fillColor('#e50914').fontSize(26).font('Helvetica-Bold').text('IMOVIES', 40, 28);
    doc
      .fillColor('#a1acc4')
      .fontSize(10)
      .font('Helvetica')
      .text('OFFICIAL DIGITAL E-TICKET  •  AI-POWERED MULTI-CITY CINEMA', 40, 60);

    doc
      .fillColor('#f5c518')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(`REF: ${booking.bookingReference}`, 380, 38, { align: 'right', width: 175 });

    // Main Card Outline
    doc.roundedRect(40, 114, 515, 340, 10).strokeColor('#d1d5db').lineWidth(1).stroke();

    // Poster (Left)
    if (posterBuffer) {
      try {
        doc.image(posterBuffer, 56, 132, { width: 120, height: 175, fit: [120, 175] });
      } catch {
        doc.rect(56, 132, 120, 175).fill('#161b29');
      }
    } else {
      doc.rect(56, 132, 120, 175).fill('#161b29');
    }

    // Movie & Show Details (Center)
    const movieTitle = booking.showId?.movieId?.title || 'Movie';
    const theatreName = booking.showId?.theatreId?.name || 'Theatre';
    const theatreAddress = booking.showId?.theatreId?.address || '';
    const screenName = booking.showId?.screenId?.name || 'Screen 1';
    const showDate = booking.showId?.showDate || '';
    const startTime = booking.showId?.startTime || '';
    const seatList = booking.seats.map((s) => `${s.seatNumber} (${s.category})`).join(', ');

    doc.fillColor('#111827').fontSize(18).font('Helvetica-Bold').text(movieTitle, 194, 132, {
      width: 220,
    });
    doc
      .fillColor('#4b5563')
      .fontSize(10)
      .font('Helvetica')
      .text(`${theatreName}`, 194, 168, { width: 220 })
      .text(`${theatreAddress}`, 194, 184, { width: 220 })
      .moveDown(0.5);

    doc
      .fillColor('#111827')
      .fontSize(10.5)
      .font('Helvetica-Bold')
      .text(`Screen: `, 194, 224, { continued: true })
      .font('Helvetica')
      .text(screenName);

    doc
      .font('Helvetica-Bold')
      .text(`Date & Time: `, 194, 244, { continued: true })
      .font('Helvetica')
      .text(`${showDate} at ${startTime}`);

    doc
      .font('Helvetica-Bold')
      .text(`Seats: `, 194, 264, { continued: true })
      .font('Helvetica')
      .text(seatList, { width: 220 });

    doc
      .font('Helvetica-Bold')
      .text(`Total Paid: `, 194, 304, { continued: true })
      .font('Helvetica')
      .text(`INR ${booking.totalAmount} (${booking.paymentStatus})`);

    // QR Code (Right)
    doc.image(qrBuffer, 425, 136, { width: 115, height: 115 });
    doc
      .fillColor('#4b5563')
      .fontSize(8)
      .font('Helvetica')
      .text('SCAN AT THEATRE ENTRY', 420, 258, { width: 125, align: 'center' });

    // Footer Note inside Card
    doc
      .moveTo(56, 345)
      .lineTo(539, 345)
      .strokeColor('#e5e7eb')
      .stroke();

    doc
      .fillColor('#6b7280')
      .fontSize(9)
      .text(
        'Important: Please carry a valid photo ID. This QR code is valid for a single entry and will be marked USED upon verification at the cinema gate.',
        56,
        362,
        { width: 480 }
      );

    doc.end();
  });
};
