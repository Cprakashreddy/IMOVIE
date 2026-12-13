import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { getFirebaseAdmin } from '../config/firebase.js';
import { signToken } from '../utils/jwt.js';
import { isValidEmail, normalizeIndianPhone } from '../utils/validators.js';
import { sendRegistrationEmail } from '../services/emailService.js';

const sanitizeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  isPhoneVerified: user.isPhoneVerified,
  preferredCityId: user.preferredCityId || null,
  createdAt: user.createdAt,
});

export const register = async (req, res, next) => {
  try {
    const { name, email, phone, password, role } = req.body;
    const allowedRole = role === 'owner' ? 'owner' : 'customer';

    if (!name || name.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    const normalizedPhone = normalizeIndianPhone(phone);
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit Indian mobile number (starting with 6-9).',
      });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }

    const existingUser = await User.findOne({
      $or: [{ email: email.trim().toLowerCase() }, { phone: normalizedPhone }],
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email or mobile number already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Generate 6-digit OTP and store only its bcrypt hash (never plain-text)
    const generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcrypt.hash(generatedOtp, 10);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: normalizedPhone,
      passwordHash,
      role: allowedRole,
      isPhoneVerified: false,
      otpHash,
      otpExpiresAt,
    });

    const { isFirebaseConfigured } = getFirebaseAdmin();
    const allowDevFallback = process.env.ALLOW_DEV_OTP_FALLBACK === 'true';

    res.status(201).json({
      success: true,
      message: 'Registration initiated. Please verify your Indian mobile number via OTP.',
      user: sanitizeUser(user),
      otpRequired: true,
      otpProvider: isFirebaseConfigured ? 'firebase' : 'dev_fallback',
      ...(allowDevFallback && !isFirebaseConfigured ? { devOtp: generatedOtp } : {}),
    });
  } catch (error) {
    next(error);
  }
};

export const verifyOtp = async (req, res, next) => {
  try {
    const { phone, otp, firebaseIdToken } = req.body;
    const normalizedPhone = normalizeIndianPhone(phone);

    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: 'Valid Indian mobile number is required.',
      });
    }

    const user = await User.findOne({ phone: normalizedPhone })
      .select('+otpHash +otpExpiresAt')
      .populate('preferredCityId', 'name state slug center');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this mobile number.',
      });
    }

    const { admin, isFirebaseConfigured } = getFirebaseAdmin();

    if (firebaseIdToken) {
      if (!isFirebaseConfigured) {
        return res.status(400).json({
          success: false,
          message: 'Firebase Admin SDK is not configured on the server.',
        });
      }
      const decodedToken = await admin.auth().verifyIdToken(firebaseIdToken);
      if (decodedToken.phone_number !== normalizedPhone) {
        return res.status(401).json({
          success: false,
          message: 'Firebase token phone number does not match this account.',
        });
      }
      user.firebaseUid = decodedToken.uid;
    } else {
      if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid 6-digit OTP.',
        });
      }

      if (!user.otpHash || !user.otpExpiresAt || user.otpExpiresAt.getTime() < Date.now()) {
        return res.status(400).json({
          success: false,
          message: 'OTP has expired or was not requested. Please request a new OTP.',
        });
      }

      const isOtpValid = await bcrypt.compare(String(otp).trim(), user.otpHash);
      if (!isOtpValid) {
        return res.status(401).json({
          success: false,
          message: 'Invalid OTP. Please check and try again.',
        });
      }
    }

    user.isPhoneVerified = true;
    user.otpHash = null;
    user.otpExpiresAt = null;
    await user.save();

    sendRegistrationEmail(user).catch(() => {});

    const token = signToken({ userId: user._id, role: user.role });

    res.status(200).json({
      success: true,
      message: 'Mobile number verified successfully.',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const resendOtp = async (req, res, next) => {
  try {
    const { phone } = req.body;
    const normalizedPhone = normalizeIndianPhone(phone);
    if (!normalizedPhone) {
      return res.status(400).json({ success: false, message: 'Valid Indian mobile number is required.' });
    }

    const user = await User.findOne({ phone: normalizedPhone });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    user.otpHash = await bcrypt.hash(generatedOtp, 10);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    const { isFirebaseConfigured } = getFirebaseAdmin();
    const allowDevFallback = process.env.ALLOW_DEV_OTP_FALLBACK === 'true';

    res.status(200).json({
      success: true,
      message: 'A new OTP has been generated.',
      ...(allowDevFallback && !isFirebaseConfigured ? { devOtp: generatedOtp } : {}),
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { identifier, email, phone, password } = req.body;
    const rawIdentifier = identifier || email || phone;

    if (!rawIdentifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email or mobile number and password are required.',
      });
    }

    const normalizedPhone = normalizeIndianPhone(rawIdentifier);
    const query = normalizedPhone
      ? { phone: normalizedPhone }
      : { email: String(rawIdentifier).trim().toLowerCase() };

    const user = await User.findOne(query)
      .select('+passwordHash')
      .populate('preferredCityId', 'name state slug center');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }

    if (!user.isPhoneVerified) {
      return res.status(403).json({
        success: false,
        requiresOtpVerification: true,
        phone: user.phone,
        message: 'Mobile number is not verified yet. Please complete OTP verification.',
      });
    }

    const token = signToken({ userId: user._id, role: user.role });

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const firebaseLogin = async (req, res, next) => {
  try {
    const { firebaseIdToken } = req.body;
    if (!firebaseIdToken) {
      return res.status(400).json({
        success: false,
        message: 'firebaseIdToken is required.',
      });
    }

    const { admin, isFirebaseConfigured } = getFirebaseAdmin();
    if (!isFirebaseConfigured) {
      return res.status(503).json({
        success: false,
        message: 'Firebase Admin SDK credentials are not configured in backend/.env.',
      });
    }

    const decoded = await admin.auth().verifyIdToken(firebaseIdToken);
    const email = decoded.email?.toLowerCase();
    const phone = decoded.phone_number ? normalizeIndianPhone(decoded.phone_number) : null;

    const queryOr = [{ firebaseUid: decoded.uid }];
    if (email) queryOr.push({ email });
    if (phone) queryOr.push({ phone });

    let user = await User.findOne({ $or: queryOr }).populate(
      'preferredCityId',
      'name state slug center'
    );

    if (!user) {
      if (!email && !phone) {
        return res.status(400).json({
          success: false,
          message: 'Firebase account must include an email or Indian mobile number.',
        });
      }
      const placeholderHash = await bcrypt.hash(decoded.uid + Date.now(), 10);
      user = await User.create({
        name: decoded.name || 'IMovies User',
        email: email || `${decoded.uid}@firebase.imovies.in`,
        phone: phone || `+9190000${String(Math.floor(10000 + Math.random() * 89999))}`,
        passwordHash: placeholderHash,
        role: 'customer',
        isPhoneVerified: Boolean(phone),
        firebaseUid: decoded.uid,
      });
    } else if (!user.firebaseUid) {
      user.firebaseUid = decoded.uid;
      if (phone) user.isPhoneVerified = true;
      await user.save();
    }

    const token = signToken({ userId: user._id, role: user.role });

    res.status(200).json({
      success: true,
      message: 'Firebase authentication successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: sanitizeUser(req.user),
  });
};

export const updatePreferredCity = async (req, res, next) => {
  try {
    const { cityId } = req.body;
    req.user.preferredCityId = cityId || null;
    await req.user.save();
    await req.user.populate('preferredCityId', 'name state slug center');

    res.status(200).json({
      success: true,
      user: sanitizeUser(req.user),
    });
  } catch (error) {
    next(error);
  }
};
