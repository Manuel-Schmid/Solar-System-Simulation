// dates worth a visit. view: options for the camera, step: speed of time
export const EVENTS = [
    { date: '1969-07-20T20:17:00Z', title: 'First humans on the Moon', text: 'Apollo 11 lands in the Sea of Tranquility.', target: 'moon', step: 3 },
    { date: '1986-02-09T12:00:00Z', title: 'Halley swings by', text: 'The most famous comet at its closest point to the Sun.', target: 'halley', step: 5, distance: 60 },
    { date: '1989-08-25T04:00:00Z', title: 'Voyager 2 at Neptune', text: 'The only visit Neptune has ever had.', target: 'neptune', step: 4 },
    { date: '1997-04-01T04:00:00Z', title: 'Comet Hale-Bopp', text: 'The great comet of 1997, with two tails you could see from a city.', target: 'halebopp', step: 5, distance: 60 },
    { date: '2003-08-27T09:51:00Z', title: 'Mars closer than in 60 000 years', text: 'Only 55.8 million km between Earth and Mars.', target: 'sun', step: 5, distance: 430, pitch: 1.1 },
    { date: '2012-06-06T01:30:00Z', title: 'Venus crosses the Sun', text: 'Seen from Earth, Venus passes right in front of the Sun. The next time is in December 2117.', target: 'venus', step: 3, sunLine: true },
    { date: '2015-07-14T11:50:00Z', title: 'New Horizons reaches Pluto', text: 'After nine years, Pluto gets a face.', target: 'pluto', step: 4 },
    { date: '2020-12-21T18:00:00Z', title: 'Jupiter meets Saturn', text: 'The great conjunction. In our sky they almost touched.', target: 'sun', step: 6, distance: 2600, pitch: 1.2 },
    { date: '2024-04-08T17:00:00Z', title: 'Eclipse over North America', text: 'Watch the shadow of the Moon cross from Mexico to Canada.', target: 'earth', step: 2, sunny: true },
    { date: '2026-08-12T16:30:00Z', title: 'Eclipse over Iceland and Spain', text: 'The first total eclipse on the European mainland since 1999.', target: 'earth', step: 2, sunny: true },
    { date: '2027-08-02T08:45:00Z', title: 'The longest eclipse for decades', text: 'Over six minutes of darkness near Luxor in Egypt.', target: 'earth', step: 2, sunny: true },
    { date: '2029-04-13T21:46:00Z', title: 'Apophis passes Earth', text: 'An asteroid of 340 m flies by closer than our television satellites.', target: 'earth', step: 3 },
    { date: '2061-07-28T12:00:00Z', title: 'Halley returns', text: 'Put it in your calendar.', target: 'halley', step: 5, distance: 60 },
    { date: '2161-05-19T12:00:00Z', title: 'Eight planets in one corner', text: 'All planets gather within about 70 degrees of the sky.', target: 'sun', step: 7, distance: 7200, pitch: 1.45 },
];

export const TOURS = [
    {
        id: 'grand', title: 'The grand tour', length: '3 min', text: 'From the Sun to the edge, one world at a time.',
        steps: [
            { target: 'sun', step: 5, seconds: 15, text: 'This is where it starts. The Sun is so heavy that everything else here is a rounding error: 99.86% of all mass is in this ball.' },
            { target: 'mercury', step: 5, text: 'Mercury is hardly larger than our Moon. A day here is twice as long as a year.' },
            { target: 'venus', step: 5, text: 'Venus could have been a second Earth. Instead a runaway greenhouse effect made it hot enough to melt lead.' },
            { target: 'earth', step: 4, text: 'Home. Everybody you have ever heard of lived here.' },
            { target: 'moon', step: 5, text: 'The Moon was probably born when a planet the size of Mars hit the young Earth.' },
            { target: 'mars', step: 4, text: 'Mars once had rivers and lakes. Now rovers look for traces of what may have lived in them.' },
            { target: 'sun', distance: 1050, pitch: 0.5, yaw: 1.2, step: 7, belts: true, text: 'Between Mars and Jupiter lies the asteroid belt. It looks crowded, but on average a million kilometres separate two of them.' },
            { target: 'jupiter', step: 3, text: 'Jupiter. All other planets would fit inside. The storm you may see here is wider than Earth.' },
            { target: 'io', step: 4, text: 'Io is kneaded by Jupiter\'s gravity until it melts inside. It is the most volcanic place we know.' },
            { target: 'saturn', step: 3, pitch: 0.35, seconds: 15, text: 'Saturn needs no introduction. Its rings are made of ice, and wide as they are, only some ten metres thick.' },
            { target: 'uranus', step: 3, text: 'Something knocked Uranus over. It rolls around the Sun on its side.' },
            { target: 'neptune', step: 3, text: 'Neptune was found with pen and paper. Someone calculated where it had to be, and there it was.' },
            { target: 'pluto', step: 5, text: 'Pluto, small and far away, with a heart of frozen nitrogen.' },
            { target: 'sun', distance: 9000, pitch: 0.75, step: 11, seconds: 15, text: 'And this is all of it. The next star is 7000 times farther away than Neptune.' },
        ],
    },
    {
        id: 'moons', title: 'Strange moons', length: '2 min', text: 'The most interesting places are often not planets.',
        steps: [
            { target: 'europa', step: 4, text: 'Under the cracked ice of Europa lies more water than in all oceans of Earth. If there is life out there, this is a good place to look.' },
            { target: 'ganymede', step: 4, text: 'Ganymede is the largest moon of all, larger than Mercury.' },
            { target: 'titan', step: 4, text: 'Titan has clouds, rain, rivers and seas. But it rains methane, at -179 °C.' },
            { target: 'enceladus', step: 4, text: 'Tiny Enceladus sprays sea water into space. A probe flew through it and found everything life needs.' },
            { target: 'mimas', step: 4, text: 'That is no moon... no, it is. The likeness is a coincidence: Star Wars came out three years before we saw this crater.' },
            { target: 'miranda', step: 4, text: 'Miranda looks as if it had been broken and put back together in a hurry.' },
            { target: 'triton', step: 4, text: 'Triton runs the wrong way round. Neptune caught it, and in a few billion years it will tear it apart.' },
            { target: 'charon', step: 5, text: 'Charon and Pluto circle each other like dancers. Their common centre lies in the empty space between them.' },
        ],
    },
    {
        id: 'machines', title: 'Things we sent up', length: '1 min', text: 'Space stations, telescopes and messages in a bottle.',
        steps: [
            { target: 'iss', step: 2, text: 'The space station is as large as a football pitch and someone has been on board every second since November 2000.' },
            { target: 'hubble', step: 2, text: 'Hubble has looked at the sky since 1990. Astronauts have repaired it five times.' },
            { target: 'jwst', step: 5, text: 'James Webb floats 1.5 million km behind Earth. It hides from the Sun to see the heat of the first galaxies.' },
            { target: 'voyager1', step: 5, text: 'Voyager 1 left in 1977 and is the farthest thing people have ever made. A radio signal needs almost a day to get there.' },
        ],
    },
];

const J = 1.8982e27, E = 5.9722e24, S = 1.98847e30;

// things you can throw into the system
export const TEMPLATES = [
    { key: 'asteroid', name: 'Asteroid', type: 'dwarf', mass: 1e21, radius: 500, color: '#b9a58e', map: 'ceres', relief: 0.9, tagline: 'You put this here', stats: {}, facts: [] },
    { key: 'earth', name: 'New Earth', type: 'planet', mass: E, radius: 6371, color: '#67e0b5', map: 'earth', night: 'earth_night', clouds: 'earth_clouds', ocean: 'earth_ocean', relief: 0.5, atmosphere: { height: 0.028, color: [0.3, 0.56, 1], density: 1 }, pole: [60, 65], spin: [0, 360], tagline: 'A fresh start', stats: {}, facts: [] },
    { key: 'giant', name: 'New giant', type: 'planet', mass: J * 3, radius: 78000, color: '#c58cff', map: 'jupiter', tint: '#b79cff', banded: 1, atmosphere: { height: 0.02, color: [0.66, 0.5, 0.95], density: 0.35 }, ring: { map: 'saturn_ring', inner: 1.3, outer: 2, opacity: 0.7 }, pole: [200, 55], spin: [0, 900], tagline: 'Three times as heavy as Jupiter', stats: {}, facts: [] },
    { key: 'star', name: 'Rogue star', type: 'star', mass: S * 0.5, radius: 420000, color: '#ff8a5c', temperature: 3600, tagline: 'A red dwarf that lost its way', stats: {}, facts: ['Two thirds of all stars are red dwarfs like this one.'] },
    { key: 'hole', name: 'Black hole', type: 'blackhole', mass: S * 3, radius: 92000, color: '#ffb37a', tagline: 'This was a bad idea', stats: {}, facts: ['It pulls like any other mass. Only when you get very close it becomes strange.'] },
];

const template = key => TEMPLATES.find(t => t.key === key);

// experiments. each one starts from the real system
export const SCENARIOS = [
    { id: 'nosun', title: 'The Sun disappears', text: 'Without its pull every planet leaves in a straight line, at exactly the speed it has right now. And the lights go out.', view: { target: 'earth', distance: 300, pitch: 0.6 }, step: 7, run: app => app.destroy('sun') },
    { id: 'hole', title: 'The Sun becomes a black hole', text: 'Surprise: nothing happens to the orbits. The mass is the same, so the pull is the same. It only gets cold and dark.', view: { target: 'sun', distance: 24, pitch: 0.13 }, step: 5, run: app => app.collapse('sun') },
    { id: 'jupiterstar', title: 'Jupiter becomes a second sun', text: 'Two stars of equal weight now circle each other. Count how many planets are left after twenty years.', view: { target: 'sun', distance: 1500, pitch: 0.9 }, step: 9, run: app => app.ignite('jupiter') },
    { id: 'flyby', title: 'A star flies past', text: 'A red dwarf crosses between the planets. Even one visit is enough to ruin the order of four billion years.', view: { target: 'sun', distance: 1900, pitch: 0.95 }, step: 9, run: app => { const s = app.system.get('sun'); app.spawn(template('star'), [s.pos[0] + 14, s.pos[1] - 3.2, 0.4], [s.vel[0] - 0.0085, s.vel[1] + 0.0008, 0]); } },
    { id: 'crash', title: 'Mars hits Earth', text: 'Something like this happened 4.5 billion years ago. The debris became the Moon. Stay a while and watch it happen.', view: { target: 'earth', distance: 3 }, step: 5, run: app => { app.remember(); const e = app.system.get('earth'), m = app.system.get('mars'), d = e.vel.map(x => x / Math.hypot(...e.vel)); m.pos = e.pos.map((p, i) => p + d[i] * 0.022 + [0.004, 0.002, 0.001][i]); m.vel = e.vel.map((v, i) => v - d[i] * 0.0105 - [0.0019, 0.00095, 0.00048][i]); app.touch(); } },
    { id: 'heavy', title: 'The Sun doubles its mass', text: 'The same speed is now too slow. All planets fall towards the Sun and swing into long, narrow orbits.', view: { target: 'sun', distance: 480, pitch: 0.9 }, step: 7, run: app => { app.remember(); app.setMass('sun', app.system.get('sun').mass * 2); } },
    { id: 'light', title: 'The Sun loses half its mass', text: 'With exactly half the mass the planets are at the limit: some just escape, others just stay.', view: { target: 'sun', distance: 900, pitch: 0.9 }, step: 8, run: app => { app.remember(); app.setMass('sun', app.system.get('sun').mass * 0.5); } },
    { id: 'stop', title: 'Earth stops', text: 'Without its speed Earth falls straight into the Sun. It takes 65 days.', view: { target: 'earth', distance: 90, pitch: 0.5 }, step: 6, run: app => { app.remember(); app.scaleVelocity('earth', 0.001); } },
    { id: 'chaos', title: 'Planets as heavy as small stars', text: 'Every planet gets 1000 times its mass. Gravity between more than two large bodies is chaos.', view: { target: 'sun', distance: 900, pitch: 1 }, step: 8, run: app => { app.remember(); for (const b of app.system.bodies) if (b.type === 'planet') b.mass *= 1000; app.touch(); } },
    { id: 'twins', title: 'A second Earth', text: 'A twin on the other side of the Sun, in the same orbit. Seen from here it would always stay hidden, for a while at least.', view: { target: 'sun', distance: 330, pitch: 1.1 }, step: 8, run: app => { const e = app.system.get('earth'), s = app.system.get('sun'); app.spawn({ ...template('earth'), name: 'Counter-Earth' }, e.pos.map((p, i) => 2 * s.pos[i] - p), e.vel.map((v, i) => 2 * s.vel[i] - v)); } },
];

