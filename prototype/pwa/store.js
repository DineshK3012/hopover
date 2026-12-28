// Hopover demo data and saved state, shared by the app shell and every screen.
(function () {
  var PEOPLE = {
    mila: { n: 'Mila', age: 27, ph: 2, lf: 4, mode: 'd', pro: 'her', job: 'Product designer', jobS: 'Designer', city: 'St Petersburg',
      free: '~45 min', freeS: '~45m', walk: '2 min', ov: '~40 min',
      q1: 'Best airport ritual', a1: 'Window seat + a sketchbook. I draw the gate crowd, never their faces.', a1s: 'Window seat + a sketchbook',
      q2: "A layover I'd happily repeat", a2: 'Six hours in Doha, one bad coffee, one great stranger and a long talk about fonts.',
      open: ['What are you sketching today?', 'Window or aisle, honestly?', 'Coffee at Runway Café?'],
      likesYou: 1, via: 'Liked your prompt', note: 'Your bookshop hack is real. Coffee before we board?',
      replies: ['Ha, fair. I sketch hands mostly. Faces feel rude.', 'Gate 14 has the best light, if you were wondering.', 'I have about forty minutes. You?', 'Deal. I will be the one with the very loud sketchbook.'] },
    jake: { n: 'Jake', age: 31, ph: 8, lf: 1, mode: 'd', pro: 'his', job: 'Firefighter', jobS: 'Firefighter', city: 'Chicago',
      free: '~1h', freeS: '~1h', walk: '4 min', ov: '~50 min',
      q1: 'My most useful skill', a1: 'I can carry four coffees and a stranger’s suitcase up any staircase.', a1s: 'Four coffees, one suitcase, any staircase',
      q2: 'Best layover hack', a2: 'The chapel by gate 9 is the quietest seat in any airport. Nobody checks.',
      open: ['Ever carried five coffees?', 'Where are you flying to?', 'Chai or coffee?'],
      matchOnLike: 1, note: 'Okay, you have my attention. Where in T3 are you?',
      replies: ['Ha. Five is the record, and only once.', 'Heading home to Chicago, long way round.', 'I am by the bookshop, grey jacket.', 'Coffee sounds right. Runway Café?'] },
    polina: { n: 'Polina', age: 28, ph: 7, lf: 3, mode: 'd', pro: 'her', job: 'Doctor, paediatrics', jobS: 'Doctor', city: 'Sochi',
      free: '~30 min', freeS: '~30m', walk: '3 min', ov: '~25 min',
      q1: 'Aisle or window', a1: 'Aisle, always. Happy to defend it over filter coffee.', a1s: 'Aisle, always',
      q2: 'I travel for', a2: 'Conferences, mostly. And the one good bakery in every city.',
      open: ['Defend the aisle seat.', 'Best bakery so far?', 'Coffee before you board?'],
      likesYou: 1, via: 'Liked your photo', note: 'Aisle, always. Happy to defend it over filter coffee.',
      replies: ['Legroom. Freedom. No climbing over anyone. I rest my case.', 'A tiny place in Lisbon. Cardamom buns.', 'I board in about forty minutes.', 'Yes. Runway Café, I will find you.'] },
    nathan: { n: 'Nathan', age: 32, ph: 15, lf: 5, mode: 'd', pro: 'his', job: 'Emergency doctor', jobS: 'ER doctor', city: 'Boston',
      free: '~1h 20m', freeS: '~1h', walk: '5 min', ov: '~1 h',
      q1: 'After a night shift I', a1: 'Find the best breakfast in a three-block radius. Airports count.', a1s: 'Hunt down the best breakfast',
      q2: 'Green flag', a2: 'You talk to the person cleaning the table like a person.',
      open: ['Best airport breakfast?', 'How was the shift?', 'Where are you headed?'],
      likeBack: 18000, note: 'Breakfast debate? I have strong opinions about T3.',
      replies: ['The masala omelette at the far food hall. Fight me.', 'Long, but I slept on the plane.', 'Boston, via Frankfurt.', 'Let us do it. Food Hall B in ten?'] },
    kira: { n: 'Kira', age: 26, ph: 13, lf: 4, mode: 'd', pro: 'her', job: 'Photographer', jobS: 'Photographer', city: 'Moscow',
      free: '~50 min', freeS: '~50m', walk: '2 min', ov: '~45 min',
      q1: 'Shot I want to take', a1: 'A crowded gate at 5 a.m., everyone half asleep and holding coffee.', a1s: 'A gate at 5 a.m.',
      q2: 'Two truths and a lie', a2: 'I have been to 31 countries. I hate tea. I once missed a flight for a sunset.',
      open: ['Which one is the lie?', 'Seen a good shot today?', 'Coffee or tea, then?'],
      matchOnLike: 1, note: 'You look like someone who knows where the good coffee is.',
      replies: ['The tea one. Obviously.', 'The light by the big windows is unreal right now.', 'I am in Zone B too. Near the plants.', 'Yes please. You pick the café.'] },
    alina: { n: 'Alina', age: 29, ph: 14, lf: 2, mode: 'd', pro: 'her', job: 'Data scientist', jobS: 'Data scientist', city: 'Novosibirsk',
      free: '~35 min', freeS: '~35m', walk: '3 min', ov: '~30 min',
      q1: 'I geek out on', a1: 'Flight delay data. I can guess your delay before the board does.', a1s: 'Flight delay data',
      q2: 'Perfect layover', a2: 'Chai, a window, and someone who argues back.',
      open: ['Predict my delay?', 'Chai order?', 'Argue about what?'],
      likeBack: 25000, note: 'Your flight will be on time. I checked. Chai?',
      replies: ['Twelve minutes late. Bet you.', 'Ginger, extra strong.', 'Anything. Pick a topic.', 'Chai at the corner stall, five minutes?'] },
    luke: { n: 'Luke', age: 28, ph: 12, lf: 3, mode: 'd', pro: 'his', job: 'Marine biologist', jobS: 'Marine biologist', city: 'San Diego',
      free: '~40 min', freeS: '~40m', walk: '3 min', ov: '~35 min',
      q1: 'Ask me about', a1: 'Why octopuses are smarter than most of my exes.', a1s: 'Octopuses, honestly',
      q2: 'My travel rule', a2: 'Always one swim, even if it is the hotel pool at midnight.',
      open: ['Okay, why octopuses?', 'Best swim so far?', 'Where to next?'],
      matchOnLike: 1, note: 'Ask me about octopuses. I dare you.',
      replies: ['Nine brains, sort of. They solve puzzles for fun.', 'Andaman Islands, last spring.', 'Goa, then home.', 'Coffee works. I am near Runway Café.'] },
    ryan: { n: 'Ryan', age: 29, ph: 3, lf: 1, mode: 'd', pro: 'his', job: 'Architect', jobS: 'Architect', city: 'Austin',
      free: '~40 min', freeS: '~40m', walk: '4 min', ov: '~40 min',
      q1: 'Best layover hack', a1: 'The charging seats behind the bookshop. Nobody sits back there.', a1s: 'The bookshop charging seats',
      q2: 'I am weirdly good at', a2: 'Guessing the architect of any airport from the ceiling.',
      open: ['Who built this ceiling?', 'Best airport so far?', 'Coffee?'],
      note: 'Coffee first? I know the quiet corner.',
      replies: ['Ha, see you in a bit.', 'Changi, every time.', 'Window table is still free.', 'On my way.'] },
    cole: { n: 'Cole', age: 34, ph: 5, lf: 1, mode: 'n', pro: 'his', obj: 'him', role: 'Founder, climate tech', roleL: 'Founder · climate tech startup', city: 'Denver', ind: 'Climate tech',
      free: '~1h', freeS: '~1h', walk: '4 min', ov: '~55 min',
      help2: 'Fundraising, Hiring', look1: 'Design partners', help: ['Fundraising', 'Hiring early teams', 'Go-to-market in India'], look: ['Design partners', 'A founding ops lead'],
      exp: [['2021–now', 'Founder & CEO, grid battery startup', 'Seed-funded · 18 people'], ['2015–21', 'Energy consultant', 'Utilities and solar parks across the American Southwest'], ['2013', 'B.Tech, electrical engineering', '']],
      topic: 'how you found your first design partners', q1: 'Intro', a1s: 'Climate founder',
      likesYou: 1, via: 'Liked your intro', note: 'Fellow founder. Twenty minutes to swap notes?', meetLine: 'Happy to talk design partners. Find me at The Book Lounge.',
      replies: ['Card sent. What is your stack for payments?', 'We found our first three through cold coffee meetings.', 'I fly at 15:40, so about an hour.', 'The Book Lounge, back corner. See you.'] },
    irina: { n: 'Irina', age: 30, ph: 6, lf: 5, mode: 'n', pro: 'her', obj: 'her', role: 'Strategy consultant', roleL: 'Strategy consultant · banking', city: 'Kazan', ind: 'Strategy',
      free: '~25 min', freeS: '~25m', walk: '3 min', ov: '~20 min',
      help2: 'Market entry, Pricing', look1: 'Fintech founders', help: ['Market entry', 'Pricing strategy', 'Bank partnerships'], look: ['Fintech founders', 'A sparring partner on pricing'],
      exp: [['2019–now', 'Senior consultant, strategy firm', 'Banking and payments'], ['2016–19', 'Analyst, retail bank', 'Cards and lending in Russia'], ['2015', 'MSc, economics', '']],
      topic: 'how you think about pricing for small shops', q1: 'Intro', a1s: 'Strategy, banking',
      likesYou: 1, via: 'Liked your prompt', note: 'Also flying to Mumbai. Quick strategy chat?', meetLine: 'Great. Food Hall B, I have twenty minutes.',
      replies: ['Pricing for small shops is my favourite problem.', 'Mumbai, then home to Kazan.', 'Boarding soon, so let us be quick.', 'Food Hall B, by the juice bar.'] },
    caleb: { n: 'Caleb', age: 36, ph: 11, lf: 2, mode: 'n', pro: 'his', obj: 'him', role: 'Head of design, SaaS', roleL: 'Head of design · B2B software', city: 'Seattle', ind: 'Design',
      free: '~1h 30m', freeS: '~1h', walk: '5 min', ov: '~1 h',
      help2: 'Design hiring, Portfolios', look1: 'Fintech product leads', help: ['Hiring designers', 'Portfolio reviews', 'Design systems'], look: ['Fintech product leads', 'Speakers for a design meetup'],
      exp: [['2020–now', 'Head of design, B2B software', 'Team of 22'], ['2014–20', 'Product designer', 'Two startups, one exit'], ['2012', 'BFA, interaction design', '']],
      topic: 'how you hire your first designers', q1: 'Intro', a1s: 'Design leader',
      matchOnLike: 1, note: 'Always up for a product chat. What are you building?', meetLine: 'Sure. Runway Café works, I will grab a table.',
      replies: ['Payments for small shops? Love that.', 'We hire for taste first, tools second.', 'I have time until 16:00.', 'Runway Café, the window side.'] },
    ethan: { n: 'Ethan', age: 33, ph: 9, mode: 'n', pro: 'his', old: 'Mumbai T2 · 3 Dec' },
    vera: { n: 'Vera', age: 27, ph: 10, mode: 'd', pro: 'her', old: 'Mumbai T2 · 3 Dec' }
  };
  var DECK = { d: ['mila', 'jake', 'polina', 'nathan', 'kira', 'alina', 'luke'], n: ['cole', 'irina', 'caleb'] };
  var KEY = 'hop-state-v1';
  function now() { return Date.now(); }
  function seed() {
    var t = now();
    return {
      me: { name: 'Anastasia', age: 31, photo: '' },
      onboarded: false, tripEnd: t + 72 * 60000, mode: 'd',
      deckPos: { d: 0, n: 0 }, liked: [], passed: [], blocked: [], matches: ['ryan', 'mila', 'cole'], focus: 'mila',
      notes: {}, unread: { ryan: 2, mila: 1 },
      chats: {
        ryan: [['t', 'Okay. Does the charging hack work?', t - 16e5], ['m', 'Every time. Nobody sits back there.', t - 15e5], ['t', "Prove it. I'm by the bookshop.", t - 12e5], ['m', 'Coffee first? Runway Café?', t - 9e5], ['t', 'Runway Café works. See you there.', t - 6e5]],
        mila: [['t', 'Your bookshop hack is real. Coffee before we board?', t - 2e6], ['m', "Ha. It's the corner past gate 14.", t - 1.9e6], ['t', 'Okay, the bookshop hack is genius.', t - 1.4e6]],
        cole: [['t', 'Fellow founder. Twenty minutes to swap notes?', t - 3e6], ['m', 'Sending my card now.', t - 2.8e6]],
        ethan: [['m', 'Thanks for the intro last week.', t - 9e8], ['t', 'Good luck with the pitch.', t - 8.9e8]],
        vera: [['t', 'Asante! Send me that piece when it runs.', t - 9.1e8]]
      },
      meetup: { pid: 'ryan', place: 'Runway Café', walk: '4 min', at: t + 18 * 60000 },
      ri: {}
    };
  }
  var S;
  function load() {
    try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
    if (!S || !S.me) S = seed();
    return S;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  load();
  var H = window.HOP = {
    P: PEOPLE, DECK: DECK, get s() { return S; }, load: load, save: save,
    reset: function () { S = seed(); save(); try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('hop-ui-') === 0) localStorage.removeItem(k); }); } catch (e) {} },
    pref: function () { try { return localStorage.getItem('hop-theme') || 'system'; } catch (e) { return 'system'; } },
    deck: function (m) {
      return DECK[m].filter(function (id) { return S.liked.indexOf(id) < 0 && S.passed.indexOf(id) < 0 && S.matches.indexOf(id) < 0 && S.blocked.indexOf(id) < 0; });
    },
    say: function (pid, who, text) { (S.chats[pid] = S.chats[pid] || []).push([who, text, now()]); save(); },
    match: function (pid) { if (S.matches.indexOf(pid) < 0) S.matches.push(pid); S.focus = pid; save(); },
    last: function (pid) { var c = S.chats[pid] || []; return c[c.length - 1]; },
    tripLeft: function () { return Math.max(0, Math.round((S.tripEnd - now()) / 60000)); },
    reply: function (pid, text) {
      var p = PEOPLE[pid], i = S.ri[pid] || 0;
      if (/coffee|caf|meet|drink|tea|chai|lounge|food|see you/i.test(text || '') && p.replies.length) return p.replies[p.replies.length - 1];
      var r = p.replies ? p.replies[i % (p.replies.length - 1 || 1)] : 'Ha, nice.';
      S.ri[pid] = i + 1; save(); return r;
    }
  };
})();
