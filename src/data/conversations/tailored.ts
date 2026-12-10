import type { Scene } from "./types";

// Conversations that only exist because of who THIS person is and what's going on between you:
// they come up when the situation tags (engine/situation.ts), the persona (engine/persona.ts) or a
// memory they hold (engine/personMemory.ts) match, and they outrank the generic scenes when they do.
// A choice's `style` is how you answer; whether it lands depends on them (engine/styles.ts).
export const TAILORED_SCENES: Scene[] = [
  // ---------------------------------------------------------------- when they're not well
  {
    id: "t-ill-friend", who: ["friend", "sibling", "coworker"], need: ["ill"], age: [14, 99],
    text: "{n} has been looking tired for weeks. Today, when you ask how they are, they say \"fine\" a bit too quickly.",
    choices: [
      { label: "Ask again, properly", style: "honest", lvl: 7, result: "{n} took a breath. It's been worse than they let on, and they've been dealing with it alone.", moment: "You asked a second time, and they told you the truth about being ill." },
      { label: "Bring food, don't ask", style: "practical", lvl: 6, hap: 1, result: "You turned up with soup and stayed an hour. Nobody said the word. Nobody had to." },
      { label: "Take them at their word", style: "deflect", lvl: -4, result: "You let it go. You'll wonder later whether you should have pushed." },
    ],
  },
  {
    id: "t-ill-parent", who: ["parent"], need: ["ill"], age: [16, 99],
    text: "{n} cancelled on you again, and when you call, {he} sounds smaller than you remember. \"It's nothing. Don't fuss.\"",
    choices: [
      { label: "Go over, and fuss anyway", style: "comfort", lvl: 9, hap: -1, result: "You fussed. {n} complained about it the whole time and didn't let go of your hand.", moment: "You went over and fussed when they said not to." },
      { label: "Ask what the doctor said", style: "practical", lvl: 6, smarts: 1, result: "{n} hadn't been. You booked it together, and {he} grumbled and went." },
      { label: "Do as they say", style: "deflect", lvl: -5, result: "{n} sounded relieved. That, somehow, was worse." },
    ],
  },
  {
    id: "t-ill-partner", who: ["partner"], need: ["ill"], age: [16, 99],
    text: "{n} has been quiet and tired and avoiding the subject. Tonight you find the appointment letter on the counter.",
    choices: [
      { label: "Sit with {him} and say you've seen it", style: "honest", lvl: 9, result: "It was the right way round. {n} cried, and then said how long {he}'d been dreading telling you.", moment: "You found out they were ill and sat down with them straight away." },
      { label: "Make dinner and say nothing yet", style: "comfort", lvl: 5, result: "You let {him} have the evening. It was the kindest thing, and it was also a delay." },
      { label: "Put it back and wait to be told", style: "deflect", lvl: -6, result: "You waited. {n} noticed you knew, eventually. It took a while to be forgiven." },
    ],
  },

  // ---------------------------------------------------------------- money between you
  {
    id: "t-owes-you", who: ["friend", "sibling", "coworker", "parent"], need: ["owesYou"], age: [16, 99],
    text: "{n} is clearly avoiding the subject of the money they owe you. They've mentioned a holiday, a new phone, and nothing else.",
    choices: [
      { label: "Bring it up, gently", style: "honest", lvl: 2, result: "{n} went red and promised a date. The date was real, which is the part that matters.", moment: "You asked for what you were owed, kindly, and they respected it." },
      { label: "Make a joke of it", style: "joke", lvl: 3, result: "{n} laughed too loudly and changed the subject. The joke did its job, the money didn't move." },
      { label: "Say it's forgotten", style: "money", lvl: 8, favor: 4, result: "You told {n} to forget it. They didn't, ever, and neither did you." },
    ],
  },
  {
    id: "t-you-owe", who: ["friend", "sibling", "parent"], need: ["youOwe"], age: [16, 99],
    text: "{n} hasn't mentioned the money you owe. That's the thing. They haven't mentioned it once, and you can feel it in every conversation.",
    choices: [
      { label: "Bring it up first, with a plan", style: "practical", lvl: 8, result: "You said a figure and a date. {n} looked relieved, as if you'd handed them back a weight.", moment: "You raised the debt before they had to." },
      { label: "Apologise for the delay", style: "honest", lvl: 5, result: "It wasn't money {n} was waiting for. It was this." },
      { label: "Hope it stays unmentioned", style: "deflect", lvl: -6, result: "It stayed unmentioned. The silence grew a shape." },
    ],
  },
  {
    id: "t-broke-friend", who: ["friend", "sibling"], need: ["youBroke"], age: [17, 99],
    text: "{n} suggests dinner somewhere you can't afford, then catches your face and says nothing.",
    choices: [
      { label: "Tell them straight you're skint", style: "honest", lvl: 7, result: "{n} said \"Right,\" and suggested cooking instead, and made it sound like the plan all along." },
      { label: "Pretend you've eaten", style: "deflect", lvl: 0, result: "You watched {n} eat. It was the longest meal of your year." },
      { label: "Put it on the card", style: "money", lvl: 1, money: -40, result: "You'll be paying for that dinner until spring. You looked fine while you did it." },
    ],
  },
  {
    id: "t-youbroke-parent", who: ["parent"], need: ["youBroke"], age: [18, 99],
    text: "{n} has noticed. They never ask, but they've started leaving food in your bag when you visit.",
    choices: [
      { label: "Thank {him}, and mean it", style: "honest", lvl: 8, hap: 2, result: "{n} said it was nothing. Their eyes said it wasn't.", moment: "You let them look after you when you were struggling." },
      { label: "Say you're fine", style: "deflect", lvl: -2, result: "\"Of course you are,\" said {n}, and put another tin in the bag." },
      { label: "Ask for a little help", style: "money", lvl: 3, money: 120, result: "{n} was out of the room before you finished. The envelope was thick." },
    ],
  },

  // ---------------------------------------------------------------- grudges and old hurt
  {
    id: "t-grudge", who: ["friend", "sibling", "parent", "partner"], need: ["grudge"], age: [14, 99],
    text: "{n} says something light and sharp. It's not about tonight. It's about something that's been sitting between you for a long time.",
    choices: [
      { label: "Ask what it's really about", style: "honest", lvl: 4, result: "{n} went still, then told you. It was about something you'd half-forgotten and they had not.", moment: "You asked what the sharpness was really about, and they told you." },
      { label: "Laugh it off", style: "joke", lvl: -2, result: "You laughed it off. {n} did not. It's still there." },
      { label: "Apologise without being sure why", style: "listen", lvl: 5, result: "It wasn't a precise apology, but it was an honest one, and {n} took it." },
    ],
  },
  {
    id: "t-missed", who: ["friend", "sibling", "parent", "partner"], need: ["missed"], mem: ["missed"], age: [14, 99],
    text: "{n} mentions, as if in passing, the day you weren't there. \"No, it's fine,\" {he} says. It isn't fine.",
    choices: [
      { label: "Own it", style: "honest", lvl: 8, result: "You said you should have been there and that you knew it. {n} didn't answer for a while. Then they hugged you.", moment: "You owned not being there, years later." },
      { label: "Explain why you couldn't", style: "practical", lvl: 1, result: "Your reasons were good. They were not what {n} was asking for." },
      { label: "Change the subject", style: "deflect", lvl: -6, result: "{n} nodded, the way you do when you've confirmed something you already knew." },
    ],
  },
  {
    id: "t-kept-score", who: ["friend", "coworker", "sibling"], temper: ["proud"], need: ["distant"], age: [16, 99],
    text: "{n} hasn't texted first in months. When you finally do, the reply is perfectly polite and tells you nothing.",
    choices: [
      { label: "Say you miss them", style: "honest", lvl: 6, result: "There was a long gap. Then: \"I miss you too, you know.\"" },
      { label: "Match their tone", style: "deflect", lvl: -4, result: "You matched the politeness. It got very polite, and then it stopped." },
      { label: "Send something silly", style: "joke", lvl: 1, result: "A photo, a silly caption. {n} sent back a single emoji. It's a start." },
    ],
  },

  // ---------------------------------------------------------------- what they want and fear
  {
    id: "t-ambition", who: ["friend", "sibling", "coworker", "partner"], value: ["ambition"], age: [18, 60],
    text: "{n} is on the edge of something: a role, a business, a move. They won't say it, but they want to be asked.",
    choices: [
      { label: "Ask what they're going for", style: "listen", lvl: 7, result: "{n} lit up. They'd been waiting for someone to ask, and you were the one who did.", moment: "You asked about what they were going for, and it mattered to them." },
      { label: "Give them your honest take", style: "advice", lvl: 5, smarts: 1, result: "You told {n} what you thought. {n} didn't agree with all of it, and kept all of it." },
      { label: "Say it sounds risky", style: "honest", lvl: 0, result: "It was a fair point. It wasn't what they came for." },
    ],
  },
  {
    id: "t-fun", who: ["friend", "sibling", "partner", "coworker"], value: ["fun"], age: [16, 60],
    text: "{n} has a plan for tonight that can only be described as a bad idea with excellent lighting.",
    choices: [
      { label: "Say yes before they finish", style: "joke", lvl: 9, hap: 5, result: "It went wrong in three separate ways and you will talk about it for a decade.", moment: "You said yes to the bad idea." },
      { label: "Negotiate it down", style: "practical", lvl: 3, hap: 2, result: "It was a smaller bad idea. {n} sulked for about four minutes." },
      { label: "Stay in", style: "deflect", lvl: -3, result: "{n} went anyway. The stories got better each time they told them." },
    ],
  },
  {
    id: "t-money-person", who: ["friend", "sibling", "partner", "parent"], value: ["money"], age: [18, 90],
    text: "{n} is going through the month's accounts at the kitchen table, with a pencil, and has a look you recognise.",
    choices: [
      { label: "Sit down and go through it with them", style: "practical", lvl: 8, smarts: 1, result: "It took two hours and a pot of tea, and {n} said it was the best conversation they'd had all year." },
      { label: "Ask what it's all for", style: "honest", lvl: 3, result: "{n} thought about it for a long time. \"Not having to do this,\" they said." },
      { label: "Make them put it down and eat", style: "comfort", lvl: 4, hap: 2, result: "They put it down. They picked it up again after you left." },
    ],
  },
  {
    id: "t-faith", who: ["friend", "sibling", "parent"], value: ["faith"], age: [16, 99],
    text: "{n} invites you to something that matters to them, with a carefulness that tells you they've been afraid of being turned down.",
    choices: [
      { label: "Go, with an open mind", style: "listen", lvl: 8, result: "You sat at the back and didn't say much. {n} saw you there, and that was all they wanted." },
      { label: "Say it isn't for you, kindly", style: "honest", lvl: 2, result: "{n} nodded. It stung a little. It was also respectful." },
      { label: "Make an excuse", style: "deflect", lvl: -3, result: "{n} knew it was an excuse. They pretended not to." },
    ],
  },
  {
    id: "t-freedom", who: ["friend", "sibling", "partner"], value: ["freedom"], age: [18, 70],
    text: "{n} has a gleam. \"What would you do if you could leave? Just up and go?\"",
    choices: [
      { label: "Tell them honestly, and ask the same", style: "honest", lvl: 8, hap: 2, result: "You talked for hours about the lives neither of you was living. It was the best conversation you've had in a year.", moment: "You told each other where you'd go if you could." },
      { label: "Say you'd miss people too much", style: "comfort", lvl: 2, result: "{n} smiled, in a way that said you'd both just learned something." },
      { label: "Say it's not realistic", style: "practical", lvl: -2, result: "It was true. It was also the wrong night for it." },
    ],
  },
  {
    id: "t-afraid", who: ["friend", "sibling", "partner", "parent"], temper: ["anxious"], age: [14, 99],
    text: "{n} has been circling something for ten minutes. Finally: \"Can I ask you something stupid?\"",
    choices: [
      { label: "Say there's no such thing", style: "comfort", lvl: 8, result: "It wasn't stupid at all. It was what they'd been afraid of for months, and now it was out.", moment: "You told them it wasn't a stupid question, and it wasn't." },
      { label: "Ask, and just listen", style: "listen", lvl: 7, result: "{n} talked, and you let the silence do the rest." },
      { label: "Reassure them quickly", style: "deflect", lvl: 1, result: "\"You'll be fine,\" you said. {n} nodded. That wasn't what they'd asked." },
    ],
  },
  {
    id: "t-volatile", who: ["friend", "sibling", "coworker", "parent"], temper: ["volatile"], age: [14, 99],
    text: "{n} arrives like weather. Something has gone wrong, and the first sentence is the worst version of it.",
    choices: [
      { label: "Let them burn it off first", style: "listen", lvl: 7, result: "You let it run. After ten minutes {n} stopped, breathing hard, and said, \"God. Sorry.\" It was never you they were angry at." },
      { label: "Tell them to calm down", style: "advice", lvl: -4, result: "It's never helped anyone in the history of the world, and it didn't help {n}." },
      { label: "Match their energy and agree", style: "joke", lvl: 3, result: "Together you were furious at an entire industry. It felt wonderful and fixed nothing." },
    ],
  },
  {
    id: "t-guarded", who: ["friend", "partner", "sibling"], temper: ["guarded"], need: ["close"], age: [16, 99],
    text: "{n} almost says something, and then doesn't. It's the third time this year, and you can see where the door is.",
    choices: [
      { label: "Leave the door open, say nothing", style: "listen", lvl: 8, result: "You waited. Twenty minutes later, without looking at you, {n} told you a thing nobody else knows.", moment: "You waited, and they told you something nobody else knows." },
      { label: "Ask what it is", style: "honest", lvl: -2, result: "{n} said it was nothing. The door closed softly." },
      { label: "Tell them you're here if ever", style: "comfort", lvl: 4, result: "{n} nodded. It wasn't today. It might be one day." },
    ],
  },

  // ---------------------------------------------------------------- you, and what's going on in your life
  {
    id: "t-you-jobless", who: ["friend", "sibling", "parent", "partner"], need: ["youJobless"], age: [20, 64],
    text: "{n} has been very careful not to ask about work. It's so careful it's practically a question.",
    choices: [
      { label: "Tell them how it really is", style: "honest", lvl: 7, hap: 2, result: "It was a relief to say it. {n} didn't try to fix it. {n} just said, \"Okay. What do you need?\"", moment: "You told them honestly that work wasn't going well." },
      { label: "Say you've got leads", style: "deflect", lvl: -1, result: "{n} nodded. You both knew. You'd both rather not have known." },
      { label: "Ask if they know anyone", style: "practical", lvl: 4, result: "{n} thought about it, and said a name, and that name turned into a lead you hadn't had before.", moment: "You asked them for help finding work." },
    ],
  },
  {
    id: "t-you-stressed", who: ["friend", "sibling", "partner", "parent"], need: ["youStressed"], age: [16, 99],
    text: "{n} looks at you and then, carefully, asks, \"When did you last sleep properly?\"",
    choices: [
      { label: "Admit you're at the end of your rope", style: "honest", lvl: 8, hap: 3, result: "{n} took your coat, made tea, and told you to sit down. You did, and it was the first time in weeks.", moment: "You told them you were at the end of your rope." },
      { label: "Insist you're coping", style: "deflect", lvl: -3, result: "{n} let it go, and kept an eye on you for the rest of the evening." },
      { label: "Make a joke of it", style: "joke", lvl: 2, result: "{n} laughed, not completely sure they were meant to." },
    ],
  },
  {
    id: "t-you-rich", who: ["friend", "sibling"], need: ["youRich"], age: [20, 99],
    text: "{n} was always the one who picked up the smaller bill, and now there's a small silence when the waiter arrives.",
    choices: [
      { label: "Pay without making it a thing", style: "money", lvl: 3, money: -80, result: "{n} said thanks, lightly, and then, later, a bit heavily." },
      { label: "Split it exactly down the middle", style: "honest", lvl: 6, money: -40, result: "{n} gave you a look, and in the look was gratitude for not making it strange." },
      { label: "Let {him} pick the place next time", style: "practical", lvl: 6, result: "It was a cheaper place than you'd have chosen, and the evening was better for it." },
    ],
  },

  // ---------------------------------------------------------------- how long you've known each other
  {
    id: "t-longknown", who: ["friend", "sibling"], need: ["longKnown", "close"], age: [24, 99],
    text: "{n} brings out an old photo of the two of you, and for a moment neither of you can say anything.",
    choices: [
      { label: "Tell the story behind it", style: "joke", lvl: 8, hap: 3, result: "You told it badly and {n} corrected you three times, and it was perfect.", moment: "You looked at an old photo of the two of you." },
      { label: "Say you're glad you're still friends", style: "honest", lvl: 7, result: "It's not the kind of thing you say. {n} said it back, which is the kind of thing that stays." },
      { label: "Put it back and change the subject", style: "deflect", lvl: -2, result: "{n} watched you put it back. The photo is still on their fridge." },
    ],
  },
  {
    id: "t-newlymet", who: ["friend", "coworker", "classmate"], need: ["newlyMet"], age: [10, 99],
    text: "You and {n} have hit the point where you either become friends or become people who say hi.",
    choices: [
      { label: "Suggest something, anything", style: "practical", lvl: 8, result: "It was coffee, then the next week it was dinner. Sometimes that's how it goes." },
      { label: "Tell them something real", style: "honest", lvl: 7, result: "It was a bit early for it. {n} gave you something real in return, though." },
      { label: "Leave it a bit longer", style: "deflect", lvl: -2, result: "It stayed polite. Some doors stay doors." },
    ],
  },

  // ---------------------------------------------------------------- family-specific
  {
    id: "t-parent-old", who: ["parent"], need: ["old"], age: [24, 99],
    text: "{n} repeats a story you've heard a hundred times. {He} has started to tell it a little differently, and {he} doesn't seem to realise.",
    choices: [
      { label: "Listen like it's new", style: "listen", lvl: 8, result: "You sat through it, and at the end {n} squeezed your hand. \"You always were patient,\" {he} said.", moment: "You listened to the story again, as if it were new." },
      { label: "Gently ask about the bits you don't know", style: "honest", lvl: 7, smarts: 1, result: "{n} brightened. There was a version of the story you'd never heard. It was better." },
      { label: "Fill in the ending", style: "joke", lvl: -2, result: "You finished it for them. {n} looked a little smaller, for a second." },
    ],
  },
  {
    id: "t-parent-proud", who: ["parent"], value: ["ambition", "money"], age: [20, 60],
    text: "{n} asks how work is going, and then asks again in a way that has an answer they're hoping for in it.",
    choices: [
      { label: "Tell them what's really going on", style: "honest", lvl: 5, result: "{n} listened more than you'd expected. They'd been afraid they were the problem." },
      { label: "Tell them what they want to hear", style: "deflect", lvl: 2, result: "{n} beamed. It was lovely, and it was a lie, and you'll carry it a bit." },
      { label: "Ask what they want for you", style: "listen", lvl: 7, result: "It was a long answer. It wasn't the answer you'd braced for.", moment: "You asked what they wanted for you, and heard the real answer." },
    ],
  },
  {
    id: "t-sibling-old", who: ["sibling"], need: ["longKnown"], age: [20, 99],
    text: "{n} says something in your mother's voice, and you both stop dead, and then collapse.",
    choices: [
      { label: "Do your father's", style: "joke", lvl: 9, hap: 4, result: "Two grown adults on a kitchen floor. It's the most you've laughed this year." },
      { label: "Say you miss it, those days", style: "honest", lvl: 7, result: "{n} went quiet. \"Me too,\" they said, and put the kettle on." },
      { label: "Check the time", style: "deflect", lvl: -2, result: "{n} saw you check. They didn't say anything." },
    ],
  },
  {
    id: "t-partner-marriage", who: ["partner"], need: ["married"], age: [22, 99],
    text: "It's a Tuesday night, nothing's wrong, and {n} says, \"Are you happy? Genuinely?\"",
    choices: [
      { label: "Say yes, and say why", style: "honest", lvl: 9, hap: 4, result: "You said the specific reasons, not the general one. {n} kept nodding, as if checking them against a list.", moment: "You told them, specifically, why you were happy." },
      { label: "Ask what's brought this on", style: "listen", lvl: 5, result: "It wasn't anything. It was everything. It was the tiredness of the ordinary, and it needed saying." },
      { label: "Say yes, and change the channel", style: "deflect", lvl: -4, result: "\"Okay,\" said {n}. It was not okay. Neither of you knew what to do with that." },
    ],
  },
  {
    id: "t-partner-new", who: ["partner"], need: ["newlyMet"], age: [14, 99],
    text: "{n} is nervous, which is sweet, and it's catching.",
    choices: [
      { label: "Tell them you're nervous too", style: "honest", lvl: 9, result: "It lowered the temperature of the whole evening. You laughed about it for an hour." },
      { label: "Make them laugh", style: "joke", lvl: 6, hap: 2, result: "It worked, and {n} said you were very good at that, and you decided to be." },
      { label: "Pretend you're not", style: "deflect", lvl: 1, result: "You were smooth, and it was exhausting, and {n} could tell." },
    ],
  },
  {
    id: "t-child-sorry", who: ["child"], need: ["young"], age: [20, 70],
    text: "{n} is hovering at your door with a look that you have, by now, learned to read: guilt, with a secret behind it.",
    choices: [
      { label: "Ask gently what happened", style: "listen", lvl: 8, result: "It was something small and enormous. You didn't shout, and {n} will remember that you didn't.", moment: "They came to you with something bad, and you didn't shout." },
      { label: "Say you already know", style: "advice", lvl: 1, result: "You didn't, actually. {n} was impressed anyway, and a bit scared." },
      { label: "Send them to their room first", style: "practical", lvl: -3, result: "{n} went. It didn't help, but it bought you a minute." },
    ],
  },
  {
    id: "t-coworker-rival", who: ["coworker"], need: ["rival"], age: [18, 70],
    text: "{n} is the one person at work you'd rather not be in a lift with. Today you are.",
    choices: [
      { label: "Say something civil", style: "honest", lvl: 4, result: "It was the shortest, strangest, most civilised conversation of your career. Something shifted a hair." },
      { label: "Look at your phone", style: "deflect", lvl: -2, result: "You both stared at your phones until the doors opened." },
      { label: "Say something pointed", style: "tease", lvl: -5, result: "It was clever. It was also a mistake." },
    ],
  },
  {
    id: "t-coworker-friend", who: ["coworker"], need: ["close"], age: [18, 70],
    text: "{n} catches you at your desk. \"Be honest. If I left, would anyone here notice?\"",
    choices: [
      { label: "Say you would, and you'd mind", style: "honest", lvl: 8, result: "It was one of those exchanges that makes work feel like it's about people.", moment: "You told a coworker that you'd mind if they left." },
      { label: "Say it's not worth it", style: "advice", lvl: 3, result: "{n} laughed. It wasn't the answer to the question that was asked, which was whether anyone cared." },
      { label: "Make a joke", style: "joke", lvl: 1, result: "It was a good joke. It was also the wrong moment." },
    ],
  },
  {
    id: "t-ex", who: ["ex"], need: ["close"], age: [18, 99],
    text: "{n} sends something innocuous: an article, no message. It's what you used to do for each other.",
    choices: [
      { label: "Reply warmly", style: "comfort", lvl: 5, result: "You were warm and not misleading, which is harder than it sounds." },
      { label: "Reply, keep it short", style: "practical", lvl: 2, result: "A thumbs up, and a thank-you. Nothing more." },
      { label: "Leave it unanswered", style: "deflect", lvl: -4, result: "It sat there. You looked at it more than once." },
    ],
  },
];
