import nodemailer from 'nodemailer';

let transporter = null;

export const isSmtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const getTransporter = () => {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
};

const sendEmailSafe = async ({ to, subject, html, attachments = [] }) => {
  const from = process.env.SMTP_FROM || 'IMovies <no-reply@imovies.in>';
  const client = getTransporter();

  if (!client) {
    console.log(`[Email Dev Log] To: ${to} | Subject: ${subject}`);
    return { delivered: false, mode: 'dev_log' };
  }

  try {
    const info = await client.sendMail({ from, to, subject, html, attachments });
    return { delivered: true, messageId: info.messageId };
  } catch (err) {
    console.error('Nodemailer send error:', err.message);
    return { delivered: false, error: err.message };
  }
};

export const sendRegistrationEmail = async (user) => {
  return sendEmailSafe({
    to: user.email,
    subject: 'Welcome to IMovies — Account Verified!',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#090b10;color:#f5f7fa;padding:28px;border-radius:12px;">
        <h1 style="color:#e50914;margin:0 0 12px;">IMovies</h1>
        <h2 style="margin:0 0 12px;">Welcome, ${user.name}!</h2>
        <p style="color:#a1acc4;">Your Indian mobile number (${user.phone}) has been verified and your IMovies account is ready.</p>
        <p style="color:#a1acc4;">Browse movies in your city, pick your seats, and enjoy seamless digital ticketing.</p>
      </div>
    `,
  });
};

export const sendBookingConfirmationEmail = async ({ user, booking, pdfBuffer }) => {
  if (
    !user?.email ||
    booking.bookingStatus !== 'CONFIRMED' ||
    !['VERIFIED', 'PAID'].includes(booking.paymentStatus)
  ) {
    return { skipped: true };
  }

  const movieTitle = booking.showId?.movieId?.title || 'Movie';
  const theatreName = booking.showId?.theatreId?.name || 'Theatre';
  const seats = booking.seats.map((s) => s.seatNumber).join(', ');

  return sendEmailSafe({
    to: user.email,
    subject: `Booking Confirmed: ${movieTitle} (${booking.bookingReference})`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#090b10;color:#f5f7fa;padding:28px;border-radius:12px;">
        <h1 style="color:#e50914;margin:0 0 12px;">IMovies Ticket Confirmed</h1>
        <p>Hi ${user.name}, your payment of <strong>INR ${booking.totalAmount}</strong> is verified.</p>
        <div style="background:#161b29;padding:16px;border-radius:8px;margin:16px 0;">
          <p style="margin:4px 0;"><strong>Booking Reference:</strong> ${booking.bookingReference}</p>
          <p style="margin:4px 0;"><strong>Movie:</strong> ${movieTitle}</p>
          <p style="margin:4px 0;"><strong>Theatre:</strong> ${theatreName}</p>
          <p style="margin:4px 0;"><strong>Show:</strong> ${booking.showId?.showDate} at ${booking.showId?.startTime}</p>
          <p style="margin:4px 0;"><strong>Seats:</strong> ${seats}</p>
        </div>
        <p style="color:#a1acc4;">Your official PDF e-ticket with QR code is attached to this email.</p>
      </div>
    `,
    attachments: pdfBuffer
      ? [
          {
            filename: `IMovies-Ticket-${booking.bookingReference}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          },
        ]
      : [],
  });
};

export const sendCancellationEmail = async ({ user, booking }) => {
  if (!user?.email) return { skipped: true };
  return sendEmailSafe({
    to: user.email,
    subject: `Booking Cancelled & Refund Update (${booking.bookingReference})`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#090b10;color:#f5f7fa;padding:28px;border-radius:12px;">
        <h1 style="color:#e50914;margin:0 0 12px;">IMovies Cancellation & Refund</h1>
        <p>Hi ${user.name}, your booking <strong>${booking.bookingReference}</strong> has been cancelled.</p>
        <p><strong>Refund Amount:</strong> INR ${booking.totalAmount}</p>
        <p><strong>Refund Status:</strong> ${booking.refundStatus} (${booking.refundId || 'Processing'})</p>
      </div>
    `,
  });
};
