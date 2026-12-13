import { GoogleGenerativeAI } from '@google/generative-ai';
import mongoose from 'mongoose';
import City from '../models/City.js';
import Movie from '../models/Movie.js';
import Show from '../models/Show.js';
import Theatre from '../models/Theatre.js';

const KNOWN_LANGUAGES = ['Telugu', 'Hindi', 'Tamil', 'English', 'Kannada', 'Malayalam'];
const KNOWN_GENRES = ['Action', 'Romance', 'Sci-Fi', 'Thriller', 'Drama', 'Crime', 'History', 'Adventure', 'Musical'];

export const recommendMovies = async (req, res, next) => {
  try {
    const { query = '', cityId, latitude, longitude } = req.body;
    const text = String(query).trim();
    const lower = text.toLowerCase();

    if (!text) {
      return res.status(400).json({ success: false, message: 'Please enter a movie query.' });
    }

    // 1. Resolve target city from natural language or selected cityId
    const allCities = await City.find({ isActive: true });
    let targetCity = allCities.find((c) => lower.includes(c.name.toLowerCase())) || null;
    if (!targetCity && cityId && mongoose.Types.ObjectId.isValid(cityId)) {
      targetCity = allCities.find((c) => String(c._id) === String(cityId)) || null;
    }

    // 2. Parse language, genre, family-friendly, budget, and "today"
    const matchedLanguage = KNOWN_LANGUAGES.find((l) => lower.includes(l.toLowerCase()));
    const matchedGenre = KNOWN_GENRES.find((g) => lower.includes(g.toLowerCase()));
    const isFamily = lower.includes('family') || lower.includes('kids');
    const isToday = lower.includes('today');

    const budgetMatch = lower.match(/(?:under|below|less than|<=?)\s*(?:rs\.?|inr|₹)?\s*(\d{2,4})/);
    const maxBudget = budgetMatch ? Number(budgetMatch[1]) : null;

    // 3. Optional nearby theatres filter if "near me" and GPS coords provided
    let nearbyTheatreIds = null;
    if (lower.includes('near') && latitude !== undefined && longitude !== undefined) {
      const nearby = await Theatre.aggregate([
        {
          $geoNear: {
            near: { type: 'Point', coordinates: [Number(longitude), Number(latitude)] },
            distanceField: 'distanceMeters',
            maxDistance: 25000,
            spherical: true,
            query: { isActive: true },
          },
        },
        { $limit: 10 },
      ]);
      nearbyTheatreIds = nearby.map((t) => t._id);
    }

    // 4. Query real Movies from MongoDB
    const movieFilter = { isActive: true, status: { $ne: 'upcoming' } };
    if (targetCity) {
      movieFilter.cityIds = targetCity._id;
    }
    if (matchedLanguage) {
      movieFilter.languages = { $in: [matchedLanguage] };
    }
    if (matchedGenre) {
      movieFilter.genres = { $in: [matchedGenre] };
    }
    if (isFamily) {
      movieFilter.certificate = { $in: ['U', 'UA'] };
    }

    let movies = await Movie.find(movieFilter).sort({ rating: -1 }).limit(8);

    // Fallback to all active movies in city if strict filter yielded 0
    if (movies.length === 0 && targetCity) {
      movies = await Movie.find({ isActive: true, status: { $ne: 'upcoming' }, cityIds: targetCity._id })
        .sort({ rating: -1 })
        .limit(5);
    }

    // 5. Check real Shows in MongoDB for each candidate movie
    const todayIso = new Date().toISOString().slice(0, 10);
    const recommendations = [];

    for (const movie of movies) {
      const showFilter = {
        movieId: movie._id,
        isActive: true,
      };
      if (targetCity) showFilter.cityId = targetCity._id;
      if (isToday) showFilter.showDate = todayIso;
      if (nearbyTheatreIds) showFilter.theatreId = { $in: nearbyTheatreIds };
      if (maxBudget) showFilter['pricing.Regular'] = { $lte: maxBudget };

      const shows = await Show.find(showFilter)
        .populate('theatreId', 'name')
        .sort({ showDate: 1, startTime: 1 })
        .limit(4);

      if ((maxBudget || isToday || nearbyTheatreIds) && shows.length === 0) {
        continue;
      }

      const minPrice = shows.length
        ? Math.min(...shows.map((s) => s.pricing?.Regular || 180))
        : null;

      recommendations.push({
        movieId: movie._id,
        title: movie.title,
        genres: movie.genres,
        languages: movie.languages,
        rating: movie.rating,
        certificate: movie.certificate,
        city: targetCity?.name || 'All Cities',
        minPrice,
        nextShows: shows.map((s) => ({
          showId: s._id,
          theatre: s.theatreId?.name,
          date: s.showDate,
          time: s.startTime,
          regularPrice: s.pricing?.Regular,
        })),
        bookingLink: `/movies/${movie._id}`,
      });
    }

    // 6. Generate natural-language reply via Gemini (grounded strictly on MongoDB data) or deterministic builder
    let reply = '';
    const geminiKey = process.env.GEMINI_API_KEY;

    if (geminiKey && recommendations.length > 0) {
      try {
        const genAI = new GoogleGenerativeAI(geminiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        const prompt = `You are the IMovies AI Assistant. Answer the user's movie query concisely (2-4 sentences) using ONLY the verified MongoDB records below. Do NOT invent any movie, theatre, timing, or price not present in the JSON.\n\nUser query: "${text}"\nCity: ${targetCity?.name || 'India'}\nVerified MongoDB results: ${JSON.stringify(recommendations)}`;
        const result = await model.generateContent(prompt);
        reply = result.response.text();
      } catch (geminiErr) {
        console.warn('Gemini fallback triggered:', geminiErr.message);
      }
    }

    if (!reply) {
      if (recommendations.length === 0) {
        reply = `I checked our live database${targetCity ? ` for ${targetCity.name}` : ''}, and no active shows matched all of your criteria right now. Try clearing the budget or switching cities.`;
      } else {
        const titles = recommendations.map((r) => `${r.title} (${r.languages.join('/')})`).join(', ');
        reply = `Based on live availability${targetCity ? ` in ${targetCity.name}` : ''}, I recommend: ${titles}. Select any movie below to view real-time seats and timings.`;
      }
    }

    res.status(200).json({
      success: true,
      sourceOfTruth: 'mongodb',
      city: targetCity ? { id: targetCity._id, name: targetCity.name } : null,
      reply,
      recommendations,
    });
  } catch (error) {
    next(error);
  }
};
