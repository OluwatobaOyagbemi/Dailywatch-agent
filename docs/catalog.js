/*
 * Daily Watch — creator suggestions and starter plans.
 * Every handle here was checked against YouTube (via the helper's /channel lookup) before
 * being added. Suggestions are matched in the browser, so typing costs no API quota.
 */
(function () {
  "use strict";

  // [handle, display name, topics]
  var CREATORS = [
    ["munroeglobal", "Myles Munroe (Munroe Global)", "faith purpose leadership kingdom"],
    ["femi_lazarus", "Femi Lazarus", "faith sermons relationships men"],
    ["SamAdeyemiTV", "Sam Adeyemi", "faith leadership mindset"],
    ["KoinoniaGlobal", "Koinonia Global", "faith sermons"],
    ["CelebrationGlobalTV", "Celebration Church TV", "faith sermons"],
    ["PastorPoju", "Pastor Poju Oyemade", "faith sermons money business"],
    ["EzinneZara", "Ezinne Zara", "relationships marriage"],
    ["PastorDolapoLawal", "Pastor Dolapo Lawal", "faith sermons relationships"],
    ["joelosteen", "Joel Osteen", "faith encouragement"],
    ["elevationchurch", "Elevation Church", "faith sermons worship"],
    ["DrTonyEvans", "Tony Evans", "faith sermons"],
    ["stevenfurtick", "Steven Furtick", "faith sermons"],
    ["TED", "TED", "ideas talks speaking leadership science"],
    ["TEDx", "TEDx Talks", "ideas talks speaking"],
    ["MaxwellLeadershipOfficial", "Maxwell Leadership", "leadership"],
    ["SimonSinek", "Simon Sinek", "leadership purpose teams"],
    ["HarvardBusinessReview", "Harvard Business Review", "business career management"],
    ["thediaryofaceo", "The Diary Of A CEO", "business entrepreneurship interviews"],
    ["garyvee", "GaryVee", "business entrepreneurship marketing"],
    ["BrendonBurchard", "Brendon Burchard", "productivity motivation"],
    ["AliAbdaal", "Ali Abdaal", "productivity studying career"],
    ["marktilbury", "Mark Tilbury", "money finance investing"],
    ["adesinaassets", "Adesina", "money finance mindset"],
    ["GrahamStephan", "Graham Stephan", "money investing real estate"],
    ["TheFinancialDiet", "The Financial Diet", "money budgeting saving"],
    ["TwoCentsPBS", "Two Cents (PBS)", "money personal finance"],
    ["ThePlainBagel", "The Plain Bagel", "investing economics"],
    ["CNBCMakeIt", "CNBC Make It", "money career business"],
    ["hubermanlab", "Andrew Huberman", "health science sleep"],
    ["JeffNippard", "Jeff Nippard", "fitness strength training"],
    ["yogawithadriene", "Yoga With Adriene", "yoga fitness mobility"],
    ["DrMarkHyman", "Mark Hyman, MD", "health nutrition"],
    ["freecodecamp", "freeCodeCamp.org", "coding programming courses"],
    ["Fireship", "Fireship", "coding programming tech"],
    ["WebDevSimplified", "Web Dev Simplified", "coding web development"],
    ["TraversyMedia", "Traversy Media", "coding web development projects"],
    ["CS50", "CS50 (Harvard)", "coding computer science"],
    ["3blue1brown", "3Blue1Brown", "math science"],
    ["khanacademy", "Khan Academy", "learning math science"],
    ["crashcourse", "CrashCourse", "learning history science"],
    ["kurzgesagt", "Kurzgesagt – In a Nutshell", "science curiosity"],
    ["veritasium", "Veritasium", "science curiosity"],
    ["philipp-humm", "Philipp Humm", "public speaking communication"],
    ["JoyceDaniels", "Joyce Daniels", "public speaking communication"],
    ["CharismaonCommand", "Charisma on Command", "communication confidence social skills"],
    ["andycrowley", "Andy Guitar", "music guitar lessons songs"],
    ["justinguitar", "JustinGuitar", "music guitar lessons songs"],
    ["MarcusVeltri", "Marcus Veltri", "music piano songs"],
    ["elevationworship", "Elevation Worship", "music songs worship gospel faith"],
    ["hillsongworship", "Hillsong Worship", "music songs worship gospel faith"],
    ["MosesBliss", "Moses Bliss", "music songs worship gospel faith"],
    ["DunsinOyekan", "Dunsin Oyekan", "music songs worship gospel faith"]
  ].map(function (c) { return { handle: c[0], name: c[1], topics: c[2] }; });

  function day(theme, creators, keywords, task) {
    return { theme: theme, creators: creators, keywords: keywords || "", task: task || "" };
  }

  var STARTERS = [
    {
      id: "faith", name: "Faith & Growth", blurb: "Sermons, purpose, leadership and relationships from trusted teachers.",
      plan: { v: 1, perDay: 3, budget: 0, fill: true, days: {
        monday: day("Purpose and identity", ["munroeglobal", "SamAdeyemiTV"], "purpose identity vision", "Write one sentence about what you're called to do this year."),
        tuesday: day("Leadership", ["MaxwellLeadershipOfficial", "SamAdeyemiTV", "munroeglobal"], "leadership leader influence", "Practise one leadership habit from today before bed."),
        wednesday: day("Relationships and marriage", ["EzinneZara", "PastorDolapoLawal", "femi_lazarus"], "marriage relationship love", "Send one message of appreciation to someone you care about."),
        thursday: day("Money and stewardship", ["PastorPoju", "marktilbury"], "money finance wealth stewardship", "Spend 10 minutes on your money: check a balance or one subscription."),
        friday: day("Character and discipline", ["femi_lazarus", "munroeglobal"], "character discipline integrity", "Pick one habit to drop this week and write it down."),
        sunday: day("Sermons", ["KoinoniaGlobal", "CelebrationGlobalTV", "PastorPoju", "femi_lazarus"], "sermon message service", "Write down the key line from today's message and one way you'll live it.")
      } }
    },
    {
      id: "career", name: "Career & Leadership", blurb: "Communication, leadership and productivity for work.",
      plan: { v: 1, perDay: 3, budget: 0, fill: true, days: {
        monday: day("Communication", ["TED", "CharismaonCommand", "JoyceDaniels"], "communication speaking conversation", "Use one idea from today in a real conversation."),
        tuesday: day("Leadership", ["SimonSinek", "MaxwellLeadershipOfficial"], "leadership leader team", "Write down one thing you'll do differently with your team."),
        wednesday: day("Productivity", ["AliAbdaal", "BrendonBurchard"], "productivity focus habits", "Plan tomorrow's top three tasks before bed."),
        thursday: day("Business and strategy", ["HarvardBusinessReview", "thediaryofaceo"], "business strategy career", "Note one idea you could suggest at work."),
        friday: day("Public speaking", ["philipp-humm", "TEDx"], "public speaking storytelling presentation", "Record a 60-second voice note explaining one idea.")
      } }
    },
    {
      id: "money", name: "Money & Business", blurb: "Budgeting, saving, investing and building a business.",
      plan: { v: 1, perDay: 3, budget: 0, fill: true, days: {
        monday: day("Budgeting and saving", ["TheFinancialDiet", "TwoCentsPBS"], "budget saving money", "Check last week's spending and find one thing to cut."),
        tuesday: day("Investing basics", ["ThePlainBagel", "TwoCentsPBS"], "investing stocks index", "Write down one question about investing to look up."),
        wednesday: day("Personal finance", ["marktilbury", "GrahamStephan"], "money finance wealth", "Move a small amount into savings today."),
        thursday: day("Business", ["CNBCMakeIt", "garyvee", "thediaryofaceo"], "business entrepreneur startup", "Write down one business idea and who it would help."),
        friday: day("Money mindset", ["adesinaassets", "marktilbury"], "money mindset wealth", "Set one money goal for this month.")
      } }
    },
    {
      id: "health", name: "Health & Fitness", blurb: "Strength, yoga, sleep and nutrition, a little each day.",
      plan: { v: 1, perDay: 2, budget: 0, fill: true, days: {
        monday: day("Strength training", ["JeffNippard"], "workout training muscle strength", "Do a 15-minute workout from today's video."),
        tuesday: day("Yoga and mobility", ["yogawithadriene"], "yoga stretch mobility", "Do 10 minutes of yoga."),
        wednesday: day("Sleep and health science", ["hubermanlab"], "sleep health energy", "Go to bed 30 minutes earlier tonight."),
        thursday: day("Nutrition", ["DrMarkHyman"], "food nutrition diet", "Add one vegetable to your next meal."),
        friday: day("Yoga and mobility", ["yogawithadriene"], "yoga stretch mobility", "Do 10 minutes of yoga."),
        saturday: day("Strength training", ["JeffNippard"], "workout training muscle strength", "Do a 15-minute workout.")
      } }
    },
    {
      id: "code", name: "Learn to Code", blurb: "Short, practical lessons for beginners and builders.",
      plan: { v: 1, perDay: 2, budget: 0, fill: true, days: {
        monday: day("Web development basics", ["WebDevSimplified"], "html css javascript beginner", "Build one small thing from today's lesson."),
        tuesday: day("Tech in 100 seconds", ["Fireship"], "javascript web code", "Write down one tool you want to try."),
        wednesday: day("Build a project", ["TraversyMedia"], "project tutorial crash course", "Spend 20 minutes coding along."),
        thursday: day("Computer science", ["CS50"], "computer science programming", "Solve one small problem from today's lecture."),
        friday: day("Math intuition", ["3blue1brown"], "math linear algebra calculus", "Explain one idea to yourself out loud.")
      } }
    },
    {
      id: "curious", name: "Curious Mind", blurb: "Science, history and big ideas explained well.",
      plan: { v: 1, perDay: 2, budget: 0, fill: true, days: {
        monday: day("Science explained", ["kurzgesagt", "veritasium"], "science universe", "Tell someone one thing you learned today."),
        tuesday: day("Ideas worth spreading", ["TED"], "ideas science future", "Write down one idea that changed your mind."),
        wednesday: day("History and the world", ["crashcourse"], "history world", "Look up one place or event from today's video."),
        thursday: day("Math and logic", ["3blue1brown", "khanacademy"], "math logic", "Try one problem from today's video."),
        friday: day("How things work", ["veritasium", "kurzgesagt"], "physics engineering", "Explain one thing from today in your own words.")
      } }
    }
  ];

  function suggest(query, exclude, limit) {
    var q = String(query || "").toLowerCase().replace(/^@/, "").trim();
    if (q.length < 2) return [];
    var ex = {};
    (exclude || []).forEach(function (h) { ex[h.toLowerCase()] = true; });
    var scored = [];
    CREATORS.forEach(function (c) {
      if (ex[c.handle.toLowerCase()]) return;
      var name = c.name.toLowerCase(), handle = c.handle.toLowerCase();
      var stem = q.length > 4 ? q.replace(/s$/, "") : q;    // "songs" also matches "song"
      var score = name.indexOf(q) === 0 || handle.indexOf(q) === 0 ? 3
        : name.indexOf(q) !== -1 || handle.indexOf(q) !== -1 ? 2
        : (c.topics.indexOf(q) !== -1 || c.topics.indexOf(stem) !== -1) ? 1 : 0;
      if (score) scored.push({ c: c, s: score });
    });
    scored.sort(function (a, b) { return b.s - a.s || a.c.name.localeCompare(b.c.name); });
    return scored.slice(0, limit || 6).map(function (x) { return x.c; });
  }

  function byHandle(handle) {
    var h = String(handle || "").toLowerCase();
    for (var i = 0; i < CREATORS.length; i++) if (CREATORS[i].handle.toLowerCase() === h) return CREATORS[i];
    return null;
  }

  /** Creators who post about a theme ("SONGS", "money and business"), best matches first. */
  function forTheme(text, exclude, limit) {
    var seen = {}, out = [];
    String(text || "").toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 3; }).forEach(function (w) {
      suggest(w, exclude, 10).forEach(function (c) { if (!seen[c.handle]) { seen[c.handle] = true; out.push(c); } });
    });
    return out.slice(0, limit || 4);
  }

  window.DWCatalog = { CREATORS: CREATORS, STARTERS: STARTERS, suggest: suggest, byHandle: byHandle, forTheme: forTheme };
})();
