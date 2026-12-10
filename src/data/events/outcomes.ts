import { Character, LifeEvent } from "../../types";
import { hasFlag } from "../../engine/school";
import { partner, mother, father, sibling } from "./helpers";

// Outcome lines for the older, story-level choices that never said how they
// turned out. Only the moments that matter live here: relationships starting
// and ending, health and money turning points, school and career forks.
// Everyday trivia is deliberately left without one. Every line reads the
// state AFTER the choice ran, so it names the real person and what changed.
type Line = (c: Character) => string;

const first = (n?: string) => (n ? n.split(" ")[0] : "them");
const mate = (c: Character) => first((partner(c) ?? [...c.relationships].reverse().find((r) => r.type === "ex"))?.name);
const ex = (c: Character) => first([...c.relationships].reverse().find((r) => r.type === "ex")?.name);
const parents = (c: Character) => {
  const m = mother(c), f = father(c);
  return m && f ? `${first(m.name)} and ${first(f.name)}` : m ? first(m.name) : f ? first(f.name) : "your parents";
};

const OUTCOMES: Record<string, Record<string, Line>> = {
  // ---- love ----
  "met-someone": {
    "Ask them out": (c) => `You ask. ${mate(c)} says yes before you finish the sentence, and you walk away grinning.`,
    "Not right now": () => "You let the moment go by. They smile, you smile, and that's all it ever is.",
  },
  "blind-date": { "Cancel last minute": () => "You text something about being sick. It's easier than walking in, and a little worse once it's sent." },
  "cheating-temptation": { "Stay loyal": (c) => `You turn it down and go home to ${mate(c)}. It stays a thing that almost happened, and you're glad it only almost did.` },
  "got-cheated-on": {
    "End it": (c) => `You tell ${ex(c)} it's over, and you mean it. The apartment is very quiet that night.`,
    "Try to work through it": (c) => `You and ${mate(c)} agree to try. Something has cracked, though, and you both know where.`,
  },
  breakup: {
    "Break up": (c) => `You say it out loud and ${ex(c)} goes quiet. It's over, and the relief and the grief show up at the same time.`,
    "Try to fix it": (c) => `You and ${mate(c)} talk it all the way through. Nothing is solved yet, but you're on the same side again.`,
  },
  engagement: {
    Propose: (c) => `${mate(c)} says yes. You've got a ring on a finger and a very long grin.`,
    "Not ready yet": (c) => `The ring stays in the drawer. ${mate(c)} doesn't ask why, and that tells you something good about them.`,
  },
  "wedding-day": { "Start planning": (c) => `You and ${mate(c)} sit down with a calendar and a list that's already too long.` },
  anniversary: {
    "Make it special": (c) => `Dinner, a card that actually says something. ${mate(c)} tears up a little, and it was worth the $200.`,
    "Let it slide this year": (c) => `You let the date go by. ${mate(c)} doesn't say a word, which is how you know it landed.`,
  },
  "unplanned-pregnancy": { "Wait and see": () => "You decide to wait a few days. It sits in the room with you the whole time." },
  "in-laws-drama": {
    "Bite your tongue": (c) => `You smile through dinner. ${mate(c)} squeezes your hand under the table and you both know what that cost you.`,
    "Say what you actually think": (c) => `You say it. It feels good for about ten seconds. ${mate(c)} is not thrilled about the car ride home.`,
  },
  "divorce-question": { "Go to couples counseling": (c) => `You and ${mate(c)} sit in a beige office and say things you've been avoiding for years. It costs $1,000 and it helps.` },
  "you-have-a-crush": { "Ask them out": () => "You finally say it. However it lands, it's said, and that's its own kind of relief." },
  "have-a-kid": { "Not yet": () => "You decide to wait. It isn't a no, just not yet." },
  "have-another-kid": { "Not yet": () => "You decide the family is the right size for now." },

  // ---- family ----
  "parent-health-decline": {
    "Help out with their care": (c) => `You step in for ${parents(c)}: appointments, groceries, the long phone calls. It's tiring and it's expensive, and they notice.`,
    "You have your own life to deal with": (c) => `You tell yourself you can't do it all. ${parents(c)} don't say anything, which is somehow worse.`,
  },
  "empty-nest": {
    "Turn their room into something for you": () => "The bed goes, the desk goes, and a room that was waiting becomes yours. It feels like permission.",
    "Leave it exactly as it was": () => "You shut the door and leave it exactly as it was. Some nights you stand in the hallway anyway.",
  },
  "sibling-adult": {
    "Be there for them": (c) => `You pick up, and you stay on the line for an hour. ${first(sibling(c)?.name)} says it's been a long time since anyone did.`,
    "Let it go to voicemail": (c) => `You let it ring out. ${first(sibling(c)?.name)} doesn't call back, and neither do you.`,
  },
  "family-reunion": {
    Go: () => "You go. The food is too much, the stories are the same ones, and you stay later than you meant to.",
    "Skip it": () => "You skip it. The photos show up in the group chat anyway, with a gap where you'd have been.",
  },
  "reconnect-estranged": {
    "Hear them out": () => "You listen all the way to the end. It doesn't fix the years, but a door that was closed is open a crack.",
    "Too much water under the bridge": () => "You say no. It was the right call, and it still doesn't feel like winning.",
  },

  // ---- body and mind ----
  "wake-up-call": { "Deal with it later": () => "You put it off. Your body files the warning away for later, and it isn't done with you." },
  "health-scare": {
    "Get treatment": () => "You get it checked and treated. $2,000 and a few bad weeks, and the scare turns into a story.",
    "Ignore it and hope it goes away": () => "You tell yourself it'll pass. It doesn't, and you've lost time you can't get back.",
  },
  "drinking-too-much": {
    "Cut back": () => "You pour less, then pour nothing on weeknights. The mornings are better and the evenings are a little duller.",
    "It's fine, you've got it under control": () => "You wave it off. The bar tab says otherwise, and so does your body.",
  },
  "burnout-stress": {
    "Take time off": () => "You take the time. By day three you can feel your shoulders drop for the first time in months.",
    "Push through it": () => "You keep going on fumes. Something is going to give, and it's usually you.",
  },
  "therapy-consideration": {
    "Try therapy": () => "You book the first appointment. Fifty minutes in, you've said something out loud that you've never told anyone.",
    "You'll figure it out yourself": () => "You decide you'll handle it on your own. You will, probably, just slower.",
  },
  "insomnia-stretch": {
    "See a doctor about it": () => "A doctor finally gives the sleepless nights a name and a plan. It's the first rest you've had in weeks.",
    "Just deal with being tired": () => "You power through on coffee. Everything is a little grayer and a little slower.",
  },
  "memory-lapses": {
    "Get checked out": () => "The tests come back and you finally know what you're dealing with. Not knowing was worse.",
    "It's probably nothing": () => "You tell yourself it's nothing. You write fewer things down, and forget a little more.",
  },

  // ---- work and money ----
  "quit-on-the-spot": {
    "Quit, right now": () => "You say it, you grab your things, and the door closes behind you. Your hands are shaking and you're laughing.",
    "Cool off and stick it out": () => "You breathe, go back to your desk, and say nothing. The job is still here. So is the anger.",
  },
  "coworker-conflict": {
    "Call it out in front of the team": (c) => c.job && (c.job.rapport ?? 50) < 45 ? "You say it in front of everyone. The room goes silent, and some people won't look at you after." : "You say it in front of the team. A few people quietly respect it.",
    "Let it slide": () => "You swallow it. It sits there under your ribs for the rest of the week.",
  },
  "promotion-chance": { "Stay quiet, keep your head down": () => "You say nothing and let the chance go by. Someone else notices, speaks up and gets it." },
  "relocation-offer": {
    "Take the opportunity": () => "You say yes to the move and the raise. The goodbyes come faster than you expected, and the friends you leave are the hard part.",
    "Turn it down, staying put": () => "You turn it down. Staying feels like the right call today, and maybe for a good while.",
  },
  "recession-layoff-scare": { "Take a pay cut to keep the job": () => "You take the cut to keep your chair. Payday is lighter, and so is your pride." },
  "boom-job-offer": {
    "Take the offer": () => "You hand in your notice and take the bigger job. The first paycheck feels like cheating.",
    "Stay loyal to your company": () => "You tell the recruiter no. Loyalty feels good right up until the next time it's tested.",
  },
  "midlife-crisis": {
    "Buy something reckless": () => "You blow $5,000 on something nobody needed. It's glorious for a week, then it's a very expensive thing in a garage.",
    "Take up a new hobby instead": () => "You sign up for something you've always wanted to try. Being bad at something new feels strangely great.",
  },
  "retirement-question": {
    Retire: () => "You hand in the paperwork. The first morning with nowhere to be is strange and wonderful.",
    "Keep working": () => "You decide to keep going a while longer. The work is familiar, and so is the ache in your back.",
  },
  "estate-planning": {
    "Write a will": () => "You sit down with a lawyer and put it all in writing. Hard to do, and somehow lighter afterward.",
    "You'll deal with that later": () => "You put it off again. Later is always the plan until it isn't.",
  },

  // ---- school ----
  "college-prep-stress": {
    "Grind through it": () => "You grind it out, late nights and cold coffee. You come out smarter and a lot more tired.",
    "Do the minimum": () => "You do just enough and spend the rest of the time doing nothing. It's a nice month, and probably a costly one.",
  },
  "after-graduation": {
    "Apply to university": () => "You send the applications off and wait. Everything in your future depends on a few emails.",
    "Learn a trade": () => "You decide to learn something with your hands. A real skill, and a paycheck at the end of it.",
  },
  "failed-a-class": {
    "Retake it": () => "You pay the $1,200 and sit the class again. It stings, but this time you know where the traps are.",
    "Drop it and move on": () => "You drop it from your schedule and keep going. The F stays on the record, quietly.",
  },
  "thinking-about-dropping-out": { "Push through": () => "You decide to finish what you started. It doesn't get easier, but you stop asking the question." },
  "academic-probation": {
    "Buckle down": () => "You cut everything but class and work. The probation notice is lifted by the end of the term.",
    "It keeps slipping": () => "You try, you really do, and it keeps slipping anyway. The letter comes again.",
  },
  senioritis: {
    Coast: () => "You coast through the last stretch. It's glorious, and your grades take the hit.",
    "Finish strong": () => "You keep your head down and finish strong. Nobody claps, but you know.",
  },
  "guidance-counselor-talk": {
    "Talk about college": () => "You walk out with a list of schools and a folder of forms. College is the plan now.",
    "Talk about a trade or apprenticeship": () => "You leave with a list of apprenticeships and a stronger feeling about working with your hands.",
    "Talk about the arts": () => "You leave with the portfolio checklist and a pep talk about doing the thing you love. The arts it is.",
    "Talk about working right away": () => "You leave with a list of employers and a plan to start earning. Work comes first.",
  },
  "lunch-table": {
    Jocks: () => "You carry your tray to the jocks' table. Someone slides over, and just like that you've got a table.",
    Nerds: () => "You pick the nerds' table. They're arguing about something obscure, and you realise you've got an opinion.",
    Artsy: () => "You sit with the artsy kids. Somebody's sketching on a napkin, and nobody asks why you're there.",
    Popular: () => "You walk to the popular table. You feel everyone's eyes on you, then somebody pats the seat beside them.",
    Loners: () => "You take the quiet table by the window. It turns out the loners are the ones who actually talk.",
  },
  "freshman-year-clique": {
    "Stick with who you know": () => "You stay with the people you already know. It's safe, and it's comfortable.",
    "Try something new": (c) => `You step outside your usual crowd and land with the ${(c.clique ?? "new").toLowerCase()} crowd. It's awkward for about a week.`,
  },
  "ask-to-prom": {
    "Ask them": (c) => hasFlag(c, "has-prom-date") ? "You ask, and they say yes. You've got a prom date." : "You ask. They say no, kindly, which is somehow worse.",
    "Go solo": () => "You decide to go on your own. A lot less scary once it's decided.",
  },
  "prom-night": {
    "Go all out": () => "You go all out: the outfit, the car, the photos. It's an unforgettable night and an expensive one.",
    "Keep it low-key": () => "You keep it simple. A good night for $60, and nobody had to be anybody they weren't.",
  },
  "someones-getting-picked-on": {
    "Step in": () => "You step between them and the bully. Your heart's pounding, and people talk about it for days.",
    "Look away": () => "You look away. Nobody notices, but you know you did, and it follows you around.",
  },
  "the-group-chat": {
    "Speak up": () => "You say something in the group chat. A few people go quiet, one DMs you thanks.",
    "Stay quiet": () => "You scroll past it and say nothing. The chat moves on, and you don't quite.",
  },
  "clique-pressure": {
    "Go along with it": () => "You go along with it. The group is happy with you, and somebody else is not.",
    Refuse: () => "You say no. It stings for a week, and you're proud of yourself anyway.",
  },
  "a-teacher-notices-you": {
    "Hear them out": () => "You stay after class and let them finish. Someone's finally paying attention to you.",
    "Brush it off": () => "You brush them off. The look on their face tells you they wanted to say something.",
  },
  "a-hazing-moment": {
    "Go along with it": (c) => c.greekHouse ? `You go along with it. It hurts, but you're in at ${c.greekHouse}.` : "You go along with it and take what comes. It hurts, and you aren't sure it was worth it.",
    Refuse: () => "You walk out. They never call you back, and you sleep fine.",
  },
  "bullying-high-school": {
    "Stand your ground": () => "You stand your ground. Your voice shakes, but the bully backs off.",
    "Try to make peace": () => "You try to talk it out. It doesn't fix everything, but it takes the edge off.",
  },
  "first-phone-first-account": {
    "Post carefully": () => "You post carefully, one clean photo and a short caption. Nothing goes wrong, and nobody remembers it.",
    Overshare: () => "You post everything: your whole day, your whole heart. Everyone sees it, and some of it won't go away.",
  },
  "rush-week": {
    "Rush a house": () => "You put your name down and show up. Rush week is a blur of handshakes and nerves.",
    "Skip it": () => "You skip it and spend the week doing your own thing. No regrets, probably.",
  },
};

// Gives a choice its outcome line only when it doesn't already have one.
export function applyOutcomes(events: LifeEvent[]): LifeEvent[] {
  return events.map((e) => {
    const lines = OUTCOMES[e.id];
    if (!lines || !e.choices) return e;
    return { ...e, choices: e.choices.map((ch) => (ch.resultText || !lines[ch.label] ? ch : { ...ch, resultText: lines[ch.label] })) };
  });
}

export const OUTCOME_KEYS = OUTCOMES;
