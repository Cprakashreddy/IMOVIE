import 'dotenv/config';
import bcrypt from 'bcryptjs';
import connectDB from '../config/db.js';
import City from '../models/City.js';
import Theatre from '../models/Theatre.js';
import Movie from '../models/Movie.js';
import Screen from '../models/Screen.js';
import Show from '../models/Show.js';
import User from '../models/User.js';
import { create400SeatLayout } from './screenLayout.js';

const CITIES_DATA = [
  { name: 'Hyderabad', state: 'Telangana', slug: 'hyderabad', coordinates: [78.4867, 17.385], isPopular: true },
  { name: 'Mumbai', state: 'Maharashtra', slug: 'mumbai', coordinates: [72.8777, 19.076], isPopular: true },
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', slug: 'visakhapatnam', coordinates: [83.2185, 17.6868], isPopular: true },
  { name: 'Rajampet', state: 'Andhra Pradesh', slug: 'rajampet', coordinates: [79.1584, 14.1951], isPopular: true },
  { name: 'Kadapa', state: 'Andhra Pradesh', slug: 'kadapa', coordinates: [78.8242, 14.4673], isPopular: true },
  { name: 'Bengaluru', state: 'Karnataka', slug: 'bengaluru', coordinates: [77.5946, 12.9716], isPopular: true },
  { name: 'Chennai', state: 'Tamil Nadu', slug: 'chennai', coordinates: [80.2707, 13.0827], isPopular: true },
  { name: 'Vijayawada', state: 'Andhra Pradesh', slug: 'vijayawada', coordinates: [80.648, 16.5062], isPopular: false },
  { name: 'Tirupati', state: 'Andhra Pradesh', slug: 'tirupati', coordinates: [79.4192, 13.6288], isPopular: false },
  { name: 'Delhi', state: 'Delhi NCR', slug: 'delhi', coordinates: [77.209, 28.6139], isPopular: true },
];

const DEMO_THEATRES_BY_SLUG = {
  hyderabad: [
    {
      name: 'Banjara Hills Cinema Plaza',
      address: 'Road No. 12, Banjara Hills, Hyderabad, Telangana 500034',
      coordinates: [78.4482, 17.4126],
      screens: 6,
      amenities: ['Dolby Atmos', '4K Laser', 'Recliner Seats'],
    },
    {
      name: 'Hitech City Multiplex',
      address: 'Madhapur Main Road, HITEC City, Hyderabad, Telangana 500081',
      coordinates: [78.3816, 17.4435],
      screens: 8,
      amenities: ['IMAX', 'Dolby Atmos', 'Valet Parking'],
    },
    {
      name: 'Secunderabad Grand Screens',
      address: 'MG Road, Secunderabad, Hyderabad, Telangana 500003',
      coordinates: [78.4983, 17.4399],
      screens: 4,
      amenities: ['Dolby Digital', 'Food Court'],
    },
    {
      name: 'Gachibowli Outer Ring Cineplex',
      address: 'Financial District, Gachibowli, Hyderabad, Telangana 500032',
      coordinates: [78.3489, 17.4165],
      screens: 5,
      amenities: ['4K Projection', 'Lounge Seating'],
    },
  ],
  rajampet: [
    {
      name: 'Rajampet Town Cine Hub',
      address: 'RS Road, Near Bus Stand, Rajampet, Andhra Pradesh 516115',
      coordinates: [79.1602, 14.1968],
      screens: 3,
      amenities: ['Dolby Digital', 'AC Auditorium'],
    },
    {
      name: 'Annamayya Highway Screens',
      address: 'Kadapa-Tirupati Highway, Rajampet, Andhra Pradesh 516115',
      coordinates: [79.1795, 14.2122],
      screens: 2,
      amenities: ['2K Laser', 'Parking'],
    },
    {
      name: 'Nandalur Valley Theatre',
      address: 'Nandalur Cross Road, Near Rajampet, Andhra Pradesh 516150',
      coordinates: [79.118, 14.265],
      screens: 2,
      amenities: ['Dolby Sound', 'Snack Bar'],
    },
  ],
  kadapa: [
    {
      name: 'Kadapa Seven Roads Multiplex',
      address: 'Seven Roads Junction, Kadapa, Andhra Pradesh 516001',
      coordinates: [78.8265, 14.469],
      screens: 4,
      amenities: ['Dolby Atmos', '4K Projection', 'AC'],
    },
    {
      name: 'RIMS Bypass Cineplex',
      address: 'Putlampalli Bypass Road, Kadapa, Andhra Pradesh 516002',
      coordinates: [78.854, 14.439],
      screens: 3,
      amenities: ['2K Digital', 'Family Lounge'],
    },
    {
      name: 'Proddatur Link Road Screens',
      address: 'Yerraguntla Highway, Kadapa District, Andhra Pradesh 516360',
      coordinates: [78.698, 14.582],
      screens: 3,
      amenities: ['Dolby Digital', 'Parking'],
    },
  ],
  mumbai: [
    {
      name: 'Bandra West Luxe Cinema',
      address: 'Linking Road, Bandra West, Mumbai, Maharashtra 400050',
      coordinates: [72.8347, 19.0607],
      screens: 6,
      amenities: ['IMAX', 'Dolby Atmos', 'Gourmet Cafe'],
    },
    {
      name: 'Andheri Infinity Screens',
      address: 'New Link Road, Andheri West, Mumbai, Maharashtra 400053',
      coordinates: [72.8311, 19.1415],
      screens: 7,
      amenities: ['4DX', 'Dolby Atmos', 'Recliners'],
    },
    {
      name: 'Lower Parel Premiere Hall',
      address: 'Senapati Bapat Marg, Lower Parel, Mumbai, Maharashtra 400013',
      coordinates: [72.8258, 18.9953],
      screens: 5,
      amenities: ['4K Laser', 'VIP Lounge'],
    },
  ],
  visakhapatnam: [
    {
      name: 'Beach Road Bayview Cinema',
      address: 'RK Beach Road, Pandurangapuram, Visakhapatnam, AP 530002',
      coordinates: [83.3215, 17.7143],
      screens: 5,
      amenities: ['Dolby Atmos', '4K Laser'],
    },
    {
      name: 'MVP Colony Multiplex',
      address: 'Sector 4, MVP Colony, Visakhapatnam, AP 530017',
      coordinates: [83.337, 17.742],
      screens: 4,
      amenities: ['Dolby Digital', 'Food Court'],
    },
    {
      name: 'Gajuwaka Steel City Screens',
      address: 'NH-16 Main Road, Gajuwaka, Visakhapatnam, AP 530026',
      coordinates: [83.208, 17.689],
      screens: 4,
      amenities: ['2K Laser', 'Parking'],
    },
  ],
  bengaluru: [
    {
      name: 'Indiranagar 100ft Cine Lounge',
      address: '100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
      coordinates: [77.6412, 12.9784],
      screens: 6,
      amenities: ['IMAX', 'Dolby Atmos', 'Recliners'],
    },
    {
      name: 'Koramangala Forum Demo Plex',
      address: 'Hosur Road, Koramangala, Bengaluru, Karnataka 560095',
      coordinates: [77.6115, 12.9345],
      screens: 7,
      amenities: ['4K Laser', 'Dolby Atmos'],
    },
    {
      name: 'Whitefield Tech Park Cinema',
      address: 'ITPL Main Road, Whitefield, Bengaluru, Karnataka 560066',
      coordinates: [77.7499, 12.9698],
      screens: 5,
      amenities: ['4DX', 'Valet Parking'],
    },
  ],
  chennai: [
    {
      name: 'T. Nagar Heritage Screens',
      address: 'Usman Road, T. Nagar, Chennai, Tamil Nadu 600017',
      coordinates: [80.2337, 13.0418],
      screens: 5,
      amenities: ['Dolby Atmos', '4K Projection'],
    },
    {
      name: 'OMR Tech Corridor Cineplex',
      address: 'Old Mahabalipuram Road, Thoraipakkam, Chennai, TN 600097',
      coordinates: [80.236, 12.9416],
      screens: 6,
      amenities: ['IMAX', 'Food Court'],
    },
  ],
  vijayawada: [
    {
      name: 'MG Road Riverfront Cinema',
      address: 'Bandar Road, Labbipet, Vijayawada, AP 520010',
      coordinates: [80.648, 16.502],
      screens: 5,
      amenities: ['Dolby Atmos', '4K Laser'],
    },
    {
      name: 'Benz Circle Multiplex',
      address: 'Benz Circle, Vijayawada, AP 520010',
      coordinates: [80.654, 16.498],
      screens: 4,
      amenities: ['2K Digital', 'Parking'],
    },
  ],
  tirupati: [
    {
      name: 'Air Bypass Road Cine Mall',
      address: 'Air Bypass Road, Tirupati, AP 517501',
      coordinates: [79.4235, 13.6335],
      screens: 4,
      amenities: ['Dolby Atmos', 'Recliners'],
    },
    {
      name: 'Renigunta Highway Screens',
      address: 'Tirupati-Renigunta Road, Tirupati, AP 517520',
      coordinates: [79.505, 13.642],
      screens: 3,
      amenities: ['2K Laser', 'Food Court'],
    },
  ],
  delhi: [
    {
      name: 'Connaught Place Heritage Hall',
      address: 'Outer Circle, Connaught Place, New Delhi 110001',
      coordinates: [77.2197, 28.6315],
      screens: 4,
      amenities: ['4K Laser', 'Dolby Atmos'],
    },
    {
      name: 'Saket Select Cineplex',
      address: 'District Centre, Saket, New Delhi 110017',
      coordinates: [77.219, 28.5285],
      screens: 7,
      amenities: ['IMAX', '4DX', 'VIP Lounge'],
    },
  ],
};

const MOVIES_SEED = [
  {
    title: 'Kalki: Eclipse Protocol',
    slug: 'kalki-eclipse-protocol',
    tagline: 'When the sky fractures, only one city remembers.',
    description:
      'A high-stakes sci-fi action spectacle set across futuristic Indian megacities as a rogue archivist uncovers an orbital defense secret.',
    posterUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=600&q=80',
    backdropUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80',
    releaseDate: new Date('2026-11-20'),
    durationMinutes: 162,
    rating: 9.1,
    certificate: 'UA',
    genres: ['Sci-Fi', 'Action', 'Thriller'],
    languages: ['Telugu', 'Hindi', 'Tamil', 'English'],
    formats: ['2D', 'IMAX', '4DX'],
    cast: ['Arjun Rao', 'Meera Nair', 'Vikram Sethi'],
    status: 'trending',
    citySlugs: ['hyderabad', 'rajampet', 'kadapa', 'mumbai', 'bengaluru', 'visakhapatnam', 'chennai', 'delhi'],
  },
  {
    title: 'Deccan Noir',
    slug: 'deccan-noir',
    tagline: 'Every alley in the old city hides a witness.',
    description:
      'A gripping neo-noir crime thriller following an investigative journalist and a retired detective across rain-soaked nights.',
    posterUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=80',
    backdropUrl: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=1400&q=80',
    releaseDate: new Date('2026-12-01'),
    durationMinutes: 144,
    rating: 8.8,
    certificate: 'A',
    genres: ['Crime', 'Thriller', 'Drama'],
    languages: ['Telugu', 'Hindi'],
    formats: ['2D', 'Dolby Atmos'],
    cast: ['Karthik Varma', 'Ananya Deshmukh'],
    status: 'trending',
    citySlugs: ['hyderabad', 'rajampet', 'kadapa', 'vijayawada', 'tirupati'],
  },
  {
    title: 'Monsoon Rhapsody',
    slug: 'monsoon-rhapsody',
    tagline: 'Two strangers, one coastal train, unforgettable music.',
    description:
      'A soulful musical romance spanning Mumbai, Konkan, and Visakhapatnam as two musicians rediscover their passion.',
    posterUrl: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=600&q=80',
    backdropUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1400&q=80',
    releaseDate: new Date('2026-11-28'),
    durationMinutes: 138,
    rating: 8.6,
    certificate: 'U',
    genres: ['Romance', 'Drama', 'Musical'],
    languages: ['Hindi', 'Telugu', 'Malayalam'],
    formats: ['2D'],
    cast: ['Rohan Kapoor', 'Nithya Menon'],
    status: 'now_showing',
    citySlugs: ['mumbai', 'visakhapatnam', 'bengaluru', 'hyderabad', 'chennai', 'delhi'],
  },
  {
    title: 'Rayalaseema Chronicles',
    slug: 'rayalaseema-chronicles',
    tagline: 'Forged in stone, remembered for generations.',
    description:
      'An epic historical drama celebrating courage, heritage, and community resilience in the heartland of Andhra Pradesh.',
    posterUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&q=80',
    backdropUrl: 'https://images.unsplash.com/photo-1440404653325-ab127d49abc1?auto=format&fit=crop&w=1400&q=80',
    releaseDate: new Date('2026-12-05'),
    durationMinutes: 156,
    rating: 9.0,
    certificate: 'UA',
    genres: ['Action', 'Drama', 'History'],
    languages: ['Telugu', 'Kannada'],
    formats: ['2D', 'Dolby Atmos'],
    cast: ['Sai Kiran', 'Keerthi Reddy'],
    status: 'now_showing',
    citySlugs: ['rajampet', 'kadapa', 'tirupati', 'vijayawada', 'hyderabad'],
  },
  {
    title: 'Cyberabad 2099',
    slug: 'cyberabad-2099',
    tagline: 'The code was never meant to be human.',
    description:
      'A sleek cyberpunk mystery where an AI ethics auditor races to stop an autonomous transit grid takeover.',
    posterUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80',
    backdropUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1400&q=80',
    releaseDate: new Date('2027-01-15'),
    durationMinutes: 148,
    rating: 0,
    certificate: 'UA',
    genres: ['Sci-Fi', 'Action'],
    languages: ['English', 'Telugu', 'Hindi', 'Tamil'],
    formats: ['2D', 'IMAX', '3D'],
    cast: ['Devendra Malhotra', 'Tara Singh'],
    status: 'upcoming',
    citySlugs: ['hyderabad', 'bengaluru', 'mumbai', 'delhi', 'chennai'],
  },
  {
    title: 'Eastern Ghats Mystery',
    slug: 'eastern-ghats-mystery',
    tagline: 'The mist hides more than ancient trails.',
    description:
      'An atmospheric adventure thriller set deep within the Eastern Ghats forest reserves.',
    posterUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=600&q=80',
    backdropUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1400&q=80',
    releaseDate: new Date('2027-02-05'),
    durationMinutes: 132,
    rating: 0,
    certificate: 'UA',
    genres: ['Thriller', 'Adventure'],
    languages: ['Telugu', 'Tamil', 'Hindi'],
    formats: ['2D'],
    cast: ['Pranav Joshi', 'Divya Sharma'],
    status: 'upcoming',
    citySlugs: ['visakhapatnam', 'rajampet', 'kadapa', 'tirupati', 'hyderabad'],
  },
];

const seedDatabase = async () => {
  try {
    await connectDB();

    console.log('Clearing existing demo collections...');
    await Promise.all([
      City.deleteMany({}),
      Theatre.deleteMany({}),
      Movie.deleteMany({}),
      Screen.deleteMany({}),
      Show.deleteMany({}),
    ]);

    // 1. Insert Cities
    const cityDocs = await City.insertMany(
      CITIES_DATA.map((c) => ({
        name: c.name,
        state: c.state,
        slug: c.slug,
        center: { type: 'Point', coordinates: c.coordinates },
        isPopular: c.isPopular,
        isActive: true,
      }))
    );

    const cityBySlug = Object.fromEntries(cityDocs.map((c) => [c.slug, c]));

    // 2. Insert Demo Theatres per City
    const theatrePayloads = [];
    for (const [slug, theatres] of Object.entries(DEMO_THEATRES_BY_SLUG)) {
      const city = cityBySlug[slug];
      if (!city) continue;
      for (const t of theatres) {
        theatrePayloads.push({
          name: t.name,
          cityId: city._id,
          address: t.address,
          location: { type: 'Point', coordinates: t.coordinates },
          screens: t.screens,
          amenities: t.amenities,
          isDemo: true,
          isActive: true,
        });
      }
    }
    const insertedTheatres = await Theatre.insertMany(theatrePayloads);

    // 3. Insert Movies mapped to specific City IDs
    const moviePayloads = MOVIES_SEED.map((m) => ({
      title: m.title,
      slug: m.slug,
      tagline: m.tagline,
      description: m.description,
      posterUrl: m.posterUrl,
      backdropUrl: m.backdropUrl,
      releaseDate: m.releaseDate,
      durationMinutes: m.durationMinutes,
      rating: m.rating,
      certificate: m.certificate,
      genres: m.genres,
      languages: m.languages,
      formats: m.formats,
      cast: m.cast,
      status: m.status,
      cityIds: m.citySlugs.map((s) => cityBySlug[s]?._id).filter(Boolean),
      isActive: true,
    }));
    const insertedMovies = await Movie.insertMany(moviePayloads);

    // 4. Seed 400-Seat (Rows A-Z + Balcony) Screens for every Theatre
    const defaultLayout = create400SeatLayout();
    const totalSeats = defaultLayout.reduce((acc, r) => acc + r.seatCount, 0);

    const screenPayloads = [];
    for (const theatre of insertedTheatres) {
      screenPayloads.push(
        {
          theatreId: theatre._id,
          name: 'Screen 1 - Dolby Atmos',
          format: '2D Dolby Atmos',
          rows: defaultLayout,
          totalSeats,
          isActive: true,
        },
        {
          theatreId: theatre._id,
          name: 'Screen 2 - Laser 4K',
          format: 'IMAX / 4K',
          rows: defaultLayout,
          totalSeats,
          isActive: true,
        }
      );
    }
    const insertedScreens = await Screen.insertMany(screenPayloads);

    // 5. Seed Shows for the next 3 days for active movies in each city
    const showDates = [0, 1, 2].map((offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return d.toISOString().slice(0, 10);
    });
    const timeSlots = ['10:30', '14:15', '18:30', '21:45'];

    const screensByTheatre = new Map();
    for (const scr of insertedScreens) {
      const key = String(scr.theatreId);
      if (!screensByTheatre.has(key)) screensByTheatre.set(key, []);
      screensByTheatre.get(key).push(scr);
    }

    const activeMovies = insertedMovies.filter((m) => m.status !== 'upcoming');
    const showPayloads = [];

    for (const theatre of insertedTheatres) {
      const theatreScreens = screensByTheatre.get(String(theatre._id)) || [];
      const cityMovies = activeMovies.filter((m) =>
        m.cityIds.some((cid) => String(cid) === String(theatre.cityId))
      );

      for (const showDate of showDates) {
        cityMovies.forEach((movie, mIdx) => {
          const screen = theatreScreens[mIdx % theatreScreens.length];
          if (!screen) return;
          const times = mIdx % 2 === 0 ? [timeSlots[0], timeSlots[2]] : [timeSlots[1], timeSlots[3]];
          for (const startTime of times) {
            showPayloads.push({
              movieId: movie._id,
              theatreId: theatre._id,
              screenId: screen._id,
              cityId: theatre.cityId,
              showDate,
              startTime,
              language: movie.languages[0] || 'Telugu',
              format: movie.formats[0] || '2D',
              pricing: {
                Regular: 180,
                Premium: 280,
                Recliner: 450,
              },
              bookedSeats: [],
              lockedSeats: [],
              isActive: true,
            });
          }
        });
      }
    }
    const insertedShows = await Show.insertMany(showPayloads);

    // 6. Upsert Demo Users (Customer + Admin) without wiping real registered users
    const customerPasswordHash = await bcrypt.hash('Password@123', 10);
    const adminPasswordHash = await bcrypt.hash('Admin@123', 10);

    await User.findOneAndUpdate(
      { email: 'customer@imovies.in' },
      {
        name: 'Demo Customer',
        email: 'customer@imovies.in',
        phone: '+919876543210',
        passwordHash: customerPasswordHash,
        role: 'customer',
        isPhoneVerified: true,
        preferredCityId: cityBySlug.hyderabad._id,
      },
      { upsert: true, new: true }
    );

    await User.findOneAndUpdate(
      { email: 'admin@imovies.in' },
      {
        name: 'IMovies Admin',
        email: 'admin@imovies.in',
        phone: '+919999988888',
        passwordHash: adminPasswordHash,
        role: 'admin',
        isPhoneVerified: true,
        preferredCityId: cityBySlug.hyderabad._id,
      },
      { upsert: true, new: true }
    );

    const ownerPasswordHash = await bcrypt.hash('Owner@123', 10);
    await User.findOneAndUpdate(
      { email: 'owner@imovies.in' },
      {
        name: 'Demo Theatre Owner',
        email: 'owner@imovies.in',
        phone: '+919777766666',
        passwordHash: ownerPasswordHash,
        role: 'owner',
        isPhoneVerified: true,
        preferredCityId: cityBySlug.hyderabad._id,
      },
      { upsert: true, new: true }
    );

    console.log(
      `Seeded ${cityDocs.length} cities, ${insertedTheatres.length} demo theatres, ${insertedScreens.length} screens (${totalSeats} seats each, A-Z + Balcony), ${insertedShows.length} shows, ${insertedMovies.length} movies, and 3 demo users.`
    );
    console.log('Demo Customer: customer@imovies.in / Password@123');
    console.log('Demo Owner:    owner@imovies.in / Owner@123');
    console.log('Demo Admin:    admin@imovies.in / Admin@123');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
};

seedDatabase();
