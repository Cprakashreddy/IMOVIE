import mongoose from 'mongoose';
import Movie from '../models/Movie.js';
import { uploadPosterBuffer } from '../services/cloudinaryService.js';

export const getMovies = async (req, res, next) => {
  try {
    const { cityId, genre, language, status, search } = req.query;
    const filter = { isActive: true };

    if (cityId && mongoose.Types.ObjectId.isValid(cityId)) {
      if (status === 'upcoming') {
        filter.status = 'upcoming';
      } else {
        filter.$or = [{ cityIds: cityId }, { status: 'upcoming' }];
      }
    }

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (genre && genre !== 'All') {
      filter.genres = { $in: [new RegExp(`^${genre.trim()}$`, 'i')] };
    }

    if (language && language !== 'All') {
      filter.languages = { $in: [new RegExp(`^${language.trim()}$`, 'i')] };
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [{ title: regex }, { tagline: regex }, { genres: regex }, { cast: regex }],
        },
      ];
    }

    let movies = await Movie.find(filter)
      .populate('cityIds', 'name slug')
      .sort({ status: 1, rating: -1, releaseDate: 1 });

    // If a newly resolved PIN-code/Nominatim city has no city-specific now_showing/trending movies yet,
    // fall back to showing active now_showing/trending movies so the catalog is never empty.
    let showingAllIndiaFallback = false;
    const hasActiveInCity = movies.some((m) => m.status !== 'upcoming');
    if (cityId && !hasActiveInCity && status !== 'upcoming') {
      const fallbackFilter = { ...filter };
      delete fallbackFilter.$or;
      movies = await Movie.find(fallbackFilter)
        .populate('cityIds', 'name slug')
        .sort({ status: 1, rating: -1, releaseDate: 1 });
      showingAllIndiaFallback = true;
    }

    res.status(200).json({
      success: true,
      showingAllIndiaFallback,
      count: movies.length,
      movies,
    });
  } catch (error) {
    next(error);
  }
};

export const getMovieById = async (req, res, next) => {
  try {
    const movie = await Movie.findById(req.params.id).populate('cityIds', 'name state slug');
    if (!movie || !movie.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Movie not found.',
      });
    }

    res.status(200).json({
      success: true,
      movie,
    });
  } catch (error) {
    next(error);
  }
};

export const createMovie = async (req, res, next) => {
  try {
    const {
      title,
      tagline,
      description,
      releaseDate,
      durationMinutes,
      rating,
      certificate,
      genres,
      languages,
      formats,
      cast,
      status,
      trailerUrl,
      posterUrl,
      backdropUrl,
      cityIds,
    } = req.body;

    if (!title || !description || !releaseDate || !durationMinutes) {
      return res.status(400).json({
        success: false,
        message: 'title, description, releaseDate, and durationMinutes are required.',
      });
    }

    let finalPosterUrl = posterUrl;
    let posterPublicId = null;

    if (req.file) {
      const uploaded = await uploadPosterBuffer(req.file.buffer);
      finalPosterUrl = uploaded.url;
      posterPublicId = uploaded.publicId;
    }

    if (!finalPosterUrl) {
      return res.status(400).json({
        success: false,
        message: 'Either a poster file upload or posterUrl is required.',
      });
    }

    const slug = `${title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const parseArray = (val) =>
      Array.isArray(val)
        ? val
        : typeof val === 'string'
          ? val.split(',').map((s) => s.trim()).filter(Boolean)
          : [];

    const movie = await Movie.create({
      title: title.trim(),
      slug,
      tagline: tagline || '',
      description,
      posterUrl: finalPosterUrl,
      posterPublicId,
      backdropUrl: backdropUrl || finalPosterUrl,
      trailerUrl: trailerUrl || '',
      releaseDate: new Date(releaseDate),
      durationMinutes: Number(durationMinutes),
      rating: rating ? Number(rating) : 0,
      certificate: certificate || 'UA',
      genres: parseArray(genres),
      languages: parseArray(languages),
      formats: parseArray(formats).length ? parseArray(formats) : ['2D'],
      cast: parseArray(cast),
      status: status || 'now_showing',
      cityIds: parseArray(cityIds),
      isActive: true,
    });

    res.status(201).json({
      success: true,
      movie,
    });
  } catch (error) {
    next(error);
  }
};
