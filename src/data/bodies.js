// Everything the simulation knows about the bodies it starts with.
// jpl: a (AU), e, i, mean longitude, longitude of perihelion, node (deg) at J2000, jplRates per century
// pole: right ascension and declination of the north pole, spin: [W0, degrees per day]

export const SUN = {
    id: 'sun', name: 'Sun', type: 'star', mass: 1.98847e30, radius: 695700, color: '#ffb35c',
    pole: [286.13, 63.87], spin: [84.176, 14.1844], map: 'sun', temperature: 5772,
    tagline: 'The star that holds everything together',
    stats: { Type: 'G2V main sequence star', Age: '4.6 billion years', Surface: '5500 °C', Core: '15 million °C', Rotation: '25 days at the equator' },
    facts: [
        'The Sun holds 99.86% of all the mass in the Solar System.',
        'Every second it turns about 600 million tonnes of hydrogen into helium.',
        'Its light needs 8 minutes and 20 seconds to reach Earth.',
        'The corona, its outer atmosphere, is hundreds of times hotter than its surface. Why is still debated.',
        'In about 5 billion years it will swell into a red giant and swallow Mercury and Venus.',
    ],
};

export const PLANETS = [
    {
        id: 'mercury', name: 'Mercury', type: 'planet', mass: 3.3011e23, radius: 2439.7, color: '#b3a79b',
        jpl: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
        jplRates: [3.7e-7, 1.906e-5, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
        pole: [281.01, 61.41], spin: [329.5469, 6.1385025], map: 'mercury', hi: true, relief: 1.1,
        tagline: 'Small, scorched and fast',
        stats: { Day: '176 Earth days', Year: '88 days', Gravity: '0.38 g', Temperature: '-173 to 427 °C', Moons: '0' },
        facts: [
            'Mercury is the smallest planet and the closest one to the Sun.',
            'One day there, from sunrise to sunrise, lasts two Mercury years.',
            'It has almost no atmosphere, so nights drop below -170 °C.',
            'Its iron core makes up about 85% of its radius.',
            'Craters near the poles never see sunlight and hold water ice.',
            'It was named after the quick-footed messenger of the Roman gods.',
        ],
    },
    {
        id: 'venus', name: 'Venus', type: 'planet', mass: 4.8675e24, radius: 6051.8, color: '#e8b872',
        jpl: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
        jplRates: [3.9e-6, -4.107e-5, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
        pole: [272.76, 67.16], spin: [160.2, -1.4813688], map: 'venus', hi: true, cover: 'venus_atmosphere',
        atmosphere: { height: 0.045, color: [0.95, 0.72, 0.38], density: 1.5 },
        tagline: 'The hottest planet, hidden under acid clouds',
        stats: { Day: '117 Earth days', Year: '225 days', Gravity: '0.91 g', Temperature: '465 °C', Moons: '0' },
        facts: [
            'Venus is hotter than Mercury, because its thick CO₂ atmosphere traps the heat.',
            'The pressure on the ground is 92 times that on Earth, like 900 m under water.',
            'It spins backwards, so the Sun rises in the west.',
            'Its clouds are made of sulfuric acid and circle the planet in four days.',
            'It is often called Earth\'s sister because the two are almost the same size.',
            'It is the brightest object in our night sky after the Moon.',
        ],
    },
    {
        id: 'earth', name: 'Earth', type: 'planet', mass: 5.9722e24, radius: 6371, color: '#4f9dff',
        jpl: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
        jplRates: [5.62e-6, -4.392e-5, -0.01294668, 35999.37244981, 0.32327364, 0],
        pole: [0, 90], spin: [190.147, 360.9856235], map: 'earth', hi: true, aurora: { low: [0.12, 1, 0.42], high: [0.55, 0.12, 0.75], power: 0.9 }, relief: 0.5,
        night: 'earth_night', clouds: 'earth_clouds', ocean: 'earth_ocean',
        atmosphere: { height: 0.028, color: [0.3, 0.56, 1], density: 1 },
        tagline: 'The only place we know that is alive',
        stats: { Day: '23 h 56 min', Year: '365.25 days', Gravity: '1 g', Temperature: '-89 to 57 °C', Moons: '1' },
        facts: [
            'Earth is the only world known to support life.',
            'Oceans cover 71% of its surface.',
            'The air is 78% nitrogen and 21% oxygen.',
            'Its axis is tilted by 23.4°, which gives us the seasons.',
            'It is the densest planet in the Solar System.',
            'Right now it carries you around the Sun at about 30 km every second.',
        ],
    },
    {
        id: 'mars', name: 'Mars', type: 'planet', mass: 6.4171e23, radius: 3389.5, color: '#e2714a',
        jpl: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
        jplRates: [1.847e-5, 7.882e-5, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
        pole: [317.68, 52.89], spin: [176.63, 350.89198226], map: 'mars', hi: true, relief: 0.8,
        atmosphere: { height: 0.022, color: [0.85, 0.5, 0.32], density: 0.35 },
        tagline: 'A cold desert that once had rivers',
        stats: { Day: '24 h 37 min', Year: '687 days', Gravity: '0.38 g', Temperature: '-143 to 35 °C', Moons: '2' },
        facts: [
            'Iron oxide, plain rust, gives Mars its red colour.',
            'Olympus Mons is the tallest volcano we know, about 22 km high.',
            'Valles Marineris is a canyon system as long as the United States is wide.',
            'Dried river beds show that water once flowed here.',
            'Sunsets on Mars are blue.',
            'Its moon Phobos is slowly falling and will break apart in about 50 million years.',
        ],
    },
    {
        id: 'jupiter', name: 'Jupiter', type: 'planet', mass: 1.8982e27, radius: 69911, color: '#d9a679', flattening: 0.0649,
        jpl: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
        jplRates: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
        pole: [268.06, 64.5], spin: [284.95, 870.536], map: 'jupiter', hi: true, aurora: { low: [0.3, 0.45, 1], high: [0.75, 0.3, 1], latitude: 74, height: 0.05, power: 2.2 }, banded: 1,
        atmosphere: { height: 0.02, color: [0.8, 0.66, 0.5], density: 0.3 },
        ring: { map: 'jupiter_ring', inner: 1.4, outer: 1.81, opacity: 0.16 },
        tagline: 'King of the planets',
        stats: { Day: '9 h 56 min', Year: '11.9 years', Gravity: '2.5 g', Temperature: '-108 °C', Moons: 'over 95' },
        facts: [
            'Jupiter is heavier than all the other planets together, two and a half times over.',
            'The Great Red Spot is a storm wider than Earth that has raged for centuries.',
            'It has the shortest day of all planets, which makes it bulge at the equator.',
            'Galileo saw its four largest moons in 1610: Io, Europa, Ganymede and Callisto.',
            'It has rings too. They are faint and made of dust.',
            'Its magnetic field is the largest structure in the Solar System after the Sun\'s.',
        ],
    },
    {
        id: 'saturn', name: 'Saturn', type: 'planet', mass: 5.6834e26, radius: 58232, color: '#e6cf9c', flattening: 0.098,
        jpl: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
        jplRates: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
        pole: [40.59, 83.54], spin: [38.9, 810.7939024], map: 'saturn', hi: true, aurora: { low: [1, 0.35, 0.5], high: [0.6, 0.3, 1], latitude: 76, height: 0.04, tilt: 1, power: 0.8 }, banded: 0.6,
        atmosphere: { height: 0.02, color: [0.9, 0.78, 0.55], density: 0.25 },
        ring: { map: 'saturn_ring', inner: 1.239, outer: 2.33, opacity: 1 },
        tagline: 'The jewel with the rings',
        stats: { Day: '10 h 33 min', Year: '29.5 years', Gravity: '1.07 g', Temperature: '-139 °C', Moons: 'over 270' },
        facts: [
            'The rings are almost pure water ice, from grains to blocks the size of a house.',
            'They span 280 000 km but are mostly only about 10 m thick.',
            'Saturn is less dense than water. It would float.',
            'It has more known moons than any other planet.',
            'A six-sided storm, wider than two Earths, sits on its north pole.',
            'Its moon Titan has lakes and rain of liquid methane.',
        ],
    },
    {
        id: 'uranus', name: 'Uranus', type: 'planet', mass: 8.681e25, radius: 25362, color: '#8fe0e3', flattening: 0.0229,
        jpl: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
        jplRates: [-0.00196176, -4.397e-5, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
        pole: [257.311, -15.175], spin: [203.81, -501.1600928], map: 'uranus', banded: 0.3,
        atmosphere: { height: 0.025, color: [0.45, 0.8, 0.88], density: 0.45 },
        ring: { map: 'uranus_ring', inner: 1.64, outer: 2.02, opacity: 0.3 },
        tagline: 'The planet that rolls on its side',
        stats: { Day: '17 h 14 min', Year: '84 years', Gravity: '0.89 g', Temperature: '-197 °C', Moons: '29' },
        facts: [
            'Uranus is tilted by 98 degrees, probably by a giant impact long ago.',
            'Each pole gets 42 years of sunlight, then 42 years of darkness.',
            'Methane in its atmosphere swallows red light and leaves the pale blue.',
            'William Herschel found it in 1781, the first planet found with a telescope.',
            'Only one spacecraft has ever been there: Voyager 2, in 1986.',
            'Most of its moons are named after characters from Shakespeare.',
        ],
    },
    {
        id: 'neptune', name: 'Neptune', type: 'planet', mass: 1.02413e26, radius: 24622, color: '#5b7cff', flattening: 0.0171,
        jpl: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
        jplRates: [0.00026291, 5.105e-5, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
        pole: [299.36, 43.46], spin: [253.18, 536.3128492], map: 'neptune', banded: 0.5,
        atmosphere: { height: 0.025, color: [0.25, 0.42, 1], density: 0.5 },
        ring: { map: 'neptune_ring', inner: 1.7, outer: 2.56, opacity: 0.16 },
        tagline: 'The windy world at the edge',
        stats: { Day: '16 h 7 min', Year: '165 years', Gravity: '1.14 g', Temperature: '-201 °C', Moons: '16' },
        facts: [
            'Neptune has the fastest winds in the Solar System, over 2000 km/h.',
            'It was found in 1846 by calculation, before anyone had knowingly seen it.',
            'It has finished only one orbit since then, in 2011.',
            'It gives off more than twice the heat it gets from the Sun.',
            'Its moon Triton orbits backwards and was probably captured.',
            'Sunlight there is 900 times weaker than on Earth.',
        ],
    },
];

export const DWARFS = [
    {
        id: 'ceres', name: 'Ceres', type: 'dwarf', mass: 9.38e20, radius: 469.7, color: '#a59d92', map: 'ceres', relief: 0.8,
        orbit: { a: 2.7691652, e: 0.0760091, i: 10.59407, node: 80.30553, peri: 73.59769, M: 77.37209, epoch: 7055.5 },
        pole: [291.42, 66.76], spin: [170.65, 952.1532], tagline: 'The largest thing in the asteroid belt',
        stats: { Day: '9 h 4 min', Year: '4.6 years', Gravity: '0.03 g', Found: '1801', Moons: '0' },
        facts: ['Ceres holds about a third of the mass of the whole asteroid belt.', 'It was called a planet for 50 years after it was found.', 'Bright spots in Occator crater are salt left behind by brine from below.'],
    },
    {
        id: 'pluto', name: 'Pluto', type: 'dwarf', mass: 1.303e22, radius: 1188.3, color: '#dcbf9f', map: 'pluto', relief: 0.5,
        jpl: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
        jplRates: [-0.00031596, 5.17e-5, 4.818e-5, 145.20780515, -0.04062942, -0.01183482],
        pole: [132.993, -6.163], spin: [302.695, 56.3625225], tagline: 'The one everybody misses',
        atmosphere: { height: 0.06, color: [0.35, 0.55, 0.95], density: 0.12 },
        stats: { Day: '6.4 days', Year: '248 years', Gravity: '0.06 g', Found: '1930', Moons: '5' },
        facts: ['Pluto was the ninth planet until 2006.', 'The bright heart is a plain of frozen nitrogen, 1000 km wide.', 'Its moon Charon is half its size. The two always show each other the same face.', 'New Horizons flew past in 2015 after nine years of travel.'],
    },
    {
        id: 'haumea', name: 'Haumea', type: 'dwarf', mass: 4.006e21, radius: 798, color: '#c9ccd4', map: 'haumea', stretch: [1.45, 0.64, 1.07],
        orbit: { a: 43.182, e: 0.19489, i: 28.2137, node: 122.167, peri: 238.779, M: 218.205, epoch: 7655.5 },
        pole: [282.6, -13], spin: [0, 2206.8], tagline: 'A spinning egg with a ring',
        ring: { map: 'uranus_ring', inner: 2.75, outer: 2.95, opacity: 0.35 },
        stats: { Day: '3 h 55 min', Year: '284 years', Gravity: '0.04 g', Found: '2004', Moons: '2' },
        facts: ['Haumea spins so fast that it is stretched into the shape of an egg.', 'It is the first dwarf planet found to have a ring.'],
    },
    {
        id: 'makemake', name: 'Makemake', type: 'dwarf', mass: 3.1e21, radius: 715, color: '#c98f6b', map: 'makemake',
        orbit: { a: 45.43, e: 0.16126, i: 28.9835, node: 79.62, peri: 294.834, M: 165.514, epoch: 7455.5 },
        pole: [0, 60], spin: [0, 378], tagline: 'Red, icy and far out',
        stats: { Day: '22 h 50 min', Year: '306 years', Gravity: '0.05 g', Found: '2005', Moons: '1' },
        facts: ['Makemake is named after the creator god of Easter Island.', 'Its surface is covered in frozen methane.'],
    },
    {
        id: 'eris', name: 'Eris', type: 'dwarf', mass: 1.6466e22, radius: 1163, color: '#dfe2e8', map: 'eris',
        orbit: { a: 67.864, e: 0.43607, i: 44.04, node: 35.951, peri: 151.639, M: 205.989, epoch: 7455.5 },
        pole: [0, 50], spin: [0, 22.8], tagline: 'The world that demoted Pluto',
        stats: { Day: '15.8 days', Year: '559 years', Gravity: '0.08 g', Found: '2005', Moons: '1' },
        facts: ['Eris is heavier than Pluto. Finding it forced astronomers to define what a planet is.', 'It is named after the Greek goddess of strife.'],
    },
];

// tp: time of perihelion in days since J2000
export const COMETS = [
    {
        id: 'halley', name: 'Halley', type: 'comet', massless: true, mass: 2.2e14, radius: 5.5, color: '#9fe3ff',
        orbit: { a: 17.857, e: 0.96714, i: 162.26, node: 58.42, peri: 111.33, tp: -5074.04 },
        tagline: 'Back in the summer of 2061',
        stats: { Year: '76 years', 'Last visit': 'February 1986', 'Next visit': 'July 2061', Nucleus: '15 × 8 km' },
        facts: ['Halley has been recorded at every visit since 240 BC.', 'It orbits backwards compared to the planets.', 'Edmond Halley predicted its return, but did not live to see it.'],
    },
    {
        id: 'encke', name: 'Encke', type: 'comet', massless: true, mass: 7e13, radius: 2.4, color: '#a8f0d8',
        orbit: { a: 2.215, e: 0.8483, i: 11.78, node: 334.57, peri: 186.54, tp: 8695 },
        tagline: 'The comet that never goes far',
        stats: { Year: '3.3 years', Nucleus: '4.8 km' },
        facts: ['Encke has the shortest period of all bright comets.', 'Its dust gives us the Taurid meteors every autumn.'],
    },
    {
        id: 'churyumov', name: '67P', type: 'comet', massless: true, mass: 9.98e12, radius: 2, color: '#d8e6c0',
        orbit: { a: 3.463, e: 0.641, i: 7.04, node: 50.15, peri: 12.78, tp: 7975.6 },
        tagline: 'The rubber duck we landed on',
        stats: { Year: '6.4 years', Nucleus: '4.3 × 4.1 km' },
        facts: ['Rosetta orbited this comet for two years, and its lander Philae touched down in November 2014.', 'The full name is Churyumov-Gerasimenko.'],
    },
    {
        id: 'halebopp', name: 'Hale-Bopp', type: 'comet', massless: true, mass: 1.3e16, radius: 30, color: '#bcd0ff',
        orbit: { a: 186, e: 0.9951, i: 89.43, node: 282.47, peri: 130.59, tp: -1005.4 },
        tagline: 'The great comet of 1997',
        stats: { Year: 'about 2500 years', Nucleus: '60 km' },
        facts: ['It was visible to the naked eye for a record 18 months.', 'Its orbit stands upright on the plane of the planets.'],
    },
];

// a (km), period (days), inclination against the equator of the planet, phase: mean longitude at J2000
const moon = (parent, id, name, radius, mass, a, period, e, inc, phase, color, extra = {}) =>
    ({ id, name, type: 'moon', parent, radius, mass, a, period, e, inc, phase, color, map: id, relief: 0.6, facts: [], ...extra });

export const MOONS = [
    moon('earth', 'moon', 'Moon', 1737.4, 7.342e22, 384400, 27.321661, 0.0549, 5.145, 0, '#cfcfcf', {
        lunar: true, hi: true, normal: 'moon_normal', relief: 0.5, tagline: 'Our companion',
        facts: ['The Moon always shows us the same face.', 'It moves away from Earth by 3.8 cm every year.', 'Twelve people have walked on it.'],
    }),
    moon('mars', 'phobos', 'Phobos', 11.27, 1.066e16, 9376, 0.31891, 0.0151, 1.08, 35, '#a8917c', { stretch: [1.18, 0.82, 1], tagline: 'Doomed little moon', facts: ['Phobos circles Mars three times a day.'] }),
    moon('mars', 'deimos', 'Deimos', 6.2, 1.476e15, 23463.2, 1.26244, 0.0002, 1.79, 200, '#b5a28d', { stretch: [1.2, 0.85, 1], tagline: 'Mars\' smaller moon', facts: ['Its escape speed is so low that you could jump off it.'] }),
    moon('jupiter', 'io', 'Io', 1821.6, 8.932e22, 421800, 1.769138, 0.0041, 0.04, 106.08, '#e9d66b', { tagline: 'The volcano moon', facts: ['Io has over 400 active volcanoes, more than any other world.'] }),
    moon('jupiter', 'europa', 'Europa', 1560.8, 4.8e22, 671100, 3.551181, 0.009, 0.47, 175.73, '#d6c3a5', { tagline: 'An ocean under ice', facts: ['Under its ice lies an ocean with more water than all of Earth\'s seas.'] }),
    moon('jupiter', 'ganymede', 'Ganymede', 2631.2, 1.4819e23, 1070400, 7.154553, 0.0013, 0.2, 120.56, '#a39685', { tagline: 'The largest moon of all', facts: ['Ganymede is larger than Mercury and has its own magnetic field.'] }),
    moon('jupiter', 'callisto', 'Callisto', 2410.3, 1.0759e23, 1882700, 16.689017, 0.0074, 0.19, 84.44, '#8d8273', { tagline: 'The most cratered world', facts: ['Its surface has hardly changed for four billion years.'] }),
    moon('saturn', 'mimas', 'Mimas', 198.2, 3.75e19, 185539, 0.942422, 0.0196, 1.57, 14, '#bdbdbd', { tagline: 'That is no space station', facts: ['The crater Herschel makes it look like the Death Star.'] }),
    moon('saturn', 'enceladus', 'Enceladus', 252.1, 1.08e20, 237948, 1.370218, 0.0047, 0.02, 200, '#f1f6fb', { tagline: 'Geysers of sea water', facts: ['It sprays salt water from a hidden ocean into space and feeds a ring with it.'] }),
    moon('saturn', 'tethys', 'Tethys', 531, 6.17e20, 294619, 1.887802, 0.0001, 1.12, 80, '#d5d5d5', { tagline: 'Almost pure ice', facts: ['A canyon runs three quarters of the way around it.'] }),
    moon('saturn', 'dione', 'Dione', 561.4, 1.095e21, 377396, 2.736915, 0.0022, 0.02, 300, '#cfcfcb', { tagline: 'Ice cliffs', facts: ['Its bright streaks are ice cliffs hundreds of metres high.'] }),
    moon('saturn', 'rhea', 'Rhea', 763.5, 2.307e21, 527108, 4.518212, 0.0013, 0.35, 150, '#c9c6c0', { tagline: 'Saturn\'s second largest moon', facts: ['It is a dirty snowball: three quarters ice, one quarter rock.'] }),
    moon('saturn', 'titan', 'Titan', 2574.7, 1.3452e23, 1221870, 15.94542, 0.0288, 0.35, 40, '#e3a94f', { tagline: 'A moon with weather', relief: 0, atmosphere: { height: 0.09, color: [1, 0.56, 0.2], density: 1.1 }, facts: ['Titan is the only moon with a thick atmosphere.', 'The probe Huygens landed there in 2005.'] }),
    moon('saturn', 'iapetus', 'Iapetus', 734.5, 1.806e21, 3560820, 79.3215, 0.0286, 15.47, 270, '#a99c86', { tagline: 'Two-faced', facts: ['One side is black as coal, the other bright as snow.'] }),
    moon('uranus', 'miranda', 'Miranda', 235.8, 6.6e19, 129390, 1.413479, 0.0013, 4.34, 10, '#c4c4c4', { tagline: 'The patchwork moon', facts: ['Verona Rupes is a cliff about 20 km high.'] }),
    moon('uranus', 'ariel', 'Ariel', 578.9, 1.25e21, 191020, 2.520379, 0.0012, 0.04, 130, '#cfc9c2', { tagline: 'The brightest moon of Uranus' }),
    moon('uranus', 'umbriel', 'Umbriel', 584.7, 1.28e21, 266300, 4.144177, 0.0039, 0.13, 240, '#8f8f8f', { tagline: 'The dark one' }),
    moon('uranus', 'titania', 'Titania', 788.4, 3.4e21, 435910, 8.705872, 0.0011, 0.08, 330, '#bdb0a6', { tagline: 'The largest moon of Uranus' }),
    moon('uranus', 'oberon', 'Oberon', 761.4, 3.08e21, 583520, 13.463234, 0.0014, 0.07, 70, '#a89a92', { tagline: 'The outermost large moon of Uranus' }),
    moon('neptune', 'triton', 'Triton', 1353.4, 2.139e22, 354759, 5.876854, 0, 156.87, 100, '#dcc8c0', { tagline: 'Captured and backwards', facts: ['Nitrogen geysers erupt at -235 °C.', 'It is a captured dwarf planet and will be torn apart one day.'] }),
    moon('pluto', 'charon', 'Charon', 606, 1.586e21, 19591, 6.38723, 0.0002, 0.08, 120, '#b3aaa2', { tagline: 'Pluto\'s other half', facts: ['Its red polar cap is made from gas that escaped from Pluto.'] }),
];

// spacecraft leaving the Solar System: direction on the sky, distance on 1 January 2025 and speed
export const PROBES = [
    { id: 'voyager1', name: 'Voyager 1', type: 'probe', dir: [258.2, 12.4], dist: 166, speed: 3.565, launched: '5 September 1977', color: '#9fd0ff', tagline: 'The farthest thing we ever built', facts: ['It took the "Pale Blue Dot" photo of Earth in 1990.', 'It carries a golden record with sounds of Earth.'] },
    { id: 'voyager2', name: 'Voyager 2', type: 'probe', dir: [301.9, -59.4], dist: 139, speed: 3.2, launched: '20 August 1977', color: '#9fd0ff', tagline: 'The only visitor to all four giants', facts: ['It is the only spacecraft that has been to Uranus and Neptune.'] },
    { id: 'newhorizons', name: 'New Horizons', type: 'probe', model: 'newhorizons', dir: [289.5, -20.3], dist: 60.9, speed: 2.88, launched: '19 January 2006', color: '#9fd0ff', tagline: 'The Pluto express', facts: ['It passed the Moon only nine hours after launch.'] },
];

export const CATALOGUE = [SUN, ...PLANETS, ...DWARFS, ...COMETS];
