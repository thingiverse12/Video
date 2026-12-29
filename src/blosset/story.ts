// ============================================================================
//  BLOSSET — berättelsen
//  En värld where Mörkret långtar efter att sluka allting. Blosset — en urgammal
//  helig eld på toppen av den sista kullen — är det sista ljuset. Du är den sista
//  väktaren. Berättelsen utspelar sig i fem vågor: prolog, tre skärvor och ett val.
// ============================================================================

export interface DialogueLine {
  who: string;   // talare / rubrik
  text: string;  // replik
}

export interface StoryBeat {
  id: string;
  lines: DialogueLine[];
}

export const TITLE = 'Blosset';
export const SUBTITLE = 'En väktares sista ljus';

export const CONTROLS = [
  'Rörelse:  W A S D  /  pilar',
  'Interaktion & dialog:  Space / Enter / klicka',
  'Börja om:  R    ·    Paus:  P',
];

// --------------------------------------------------------------------------
//  Berättelsen i ordning. Varje "beat" triggas av en händelse i spelet.
// --------------------------------------------------------------------------
export const STORY: StoryBeat[] = [
  // ---- Prolog (spelets början) ------------------------------------------
  {
    id: 'start',
    lines: [
      {
        who: 'KAEL',
        text: 'Blosset flämtar sista gången. Gamle Kälare ligger tyst vid dess fot — och nu är jag den sista sommätt vaka.',
      },
      {
        who: 'KAEL',
        text: 'Jag tager värmen i egna händer. Varje fläck av ljus är från nu en kamp, och mörkret Snabbare än innan.',
      },
      {
        who: 'LYRA',
        text: 'Du följer Gamle Kälares strid. Jag bär fortfarande över den döda floden — men vattnet ljusnar sämre för varje natt.',
      },
      {
        who: 'LYRA',
        text: 'Skydda elden. När Mörkret når Blosset, slukar det allt som växte här — och allt som vi mindes.',
      },
    ],
  },

  // ---- Skärva 1: nordliga dalen (första eldstammen) ---------------------
  {
    id: 'ember1',
    lines: [
      {
        who: 'KAEL',
        text: 'Här i norr ligger den första eldstammen. Något vackert, något gammalt — det glimmar som om det minns.',
      },
      {
        who: 'VÄRLDSFOLKET',
        text: 'Den bär ljusets hjärta. Ta den hem till Blosset, så brinner det länge — men sök inte för djupt. Mörkret gillar djupa ställen.',
      },
    ],
  },

  // ---- Skärva 2: berghålan (den gamla elden) ----------------------------
  {
    id: 'ember2',
    lines: [
      {
        who: 'KAEL',
        text: 'I berget låg den förra elden — ett gammalt hjärta av ljus, inklämt i sten som glömde hur man andas.',
      },
      {
        who: 'KAEL',
        text: 'Blosset är inte en fången. Det är en väckare. Mörkret trängs inte bort av elden — det följer den, som vålnaden följer ljudet.',
      },
      {
        who: 'VÄRLDSFOLKET',
        text: 'Vänta. Måste du verkligen ta den? Dess värme når längre än du tror — och längre värme lockar längre mörker.',
      },
    ],
  },

  // ---- Skärva 3: den södra ravinen (valens förutsättning) ---------------
  {
    id: 'ember3',
    lines: [
      {
        who: 'VÄRLDSFOLKET',
        text: 'Det sista hjärtat är i söder. Ta det, och du har alla tre — då är valet ditt, och ingen kan ta det från dig.',
      },
      {
        who: 'KAEL',
        text: 'Allt jag samlar är både räddning och risk. Varje gnista som håller Blosset vid liv är också en fläck som Mörkret kan hålla fast vid.',
      },
      {
        who: 'VÄRLDSFOLKET',
        text: 'Du förstår nu. Det är inte en strid om eld. Det är ett val om vad du vill offra för att andra ska få ljus.',
      },
    ],
  },

  // ---- Utgång 1: släck Blosset -----------------------------------------
  {
    id: 'ending_extinguish',
    lines: [
      {
        who: 'KAEL',
        text: 'Jag sänker låget. En sista gnista, och sedan tystnad — inga fler vågor, ingen mer kamp.',
      },
      {
        who: 'KAEL',
        text: 'Mörkret sjunker ner, mörkt och stilla. Världen bleknar till kväll, och allt som var tungt blir lättare.',
      },
      {
        who: 'KAEL',
        text: 'Blosset slocknade. Inget ljus återstår — men ingen längre strid. Väktaren sover nu, för alla.',
      },
    ],
  },

  // ---- Utgång 2: brin med hjärtat --------------------------------------
  {
    id: 'ending_fuel',
    lines: [
      {
        who: 'KAEL',
        text: 'Jag lägger det gamla hjärtat i elden. Den blossar upp — inte som en fläck, utan som en ny sol över dalen.',
      },
      {
        who: 'KAEL',
        text: 'Mörkret dras tillbaka, nu och för en hel generation. Inget glömmer vad det kostade — men allt får ljus igen.',
      },
      {
        who: 'KAEL',
        text: 'Blosset blev en sol. Väktaren lever inte längre buren av ljuset — den är ljuset.',
      },
    ],
  },
];

export function beat(id: string): StoryBeat | undefined {
  return STORY.find((b) => b.id === id);
}
