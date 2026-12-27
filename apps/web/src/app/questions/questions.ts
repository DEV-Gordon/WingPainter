export interface Question {
  /** Its address: `#/questions/bans`. People paste it to each other, so it does not change. */
  readonly id: string;
  readonly question: string;
  readonly answer: readonly string[];
  readonly link?: { readonly text: string; readonly href: string };
}

const ROADMAP = 'https://github.com/DEV-Gordon/WingPainter#roadmap';

/** Only what was checked. Every text has its Spanish in `language/es.ts`. */
export const QUESTIONS: readonly { readonly name: string; readonly questions: readonly Question[] }[] = [
  {
    name: 'Your game and your privacy',
    questions: [
      {
        id: 'folder',
        question: 'Why does it ask for the folder of War Thunder?',
        answer: ['Your skin is painted on the shape of the aircraft, and that shape is in the files of the game. UserSkins alone is not enough: it only has skins.', 'The page can only read. It cannot change or delete anything there.'],
      },
      {
        id: 'sent',
        question: 'Is anything sent?',
        answer: ['No. Your game, your images and your skins are read inside your browser and stay there. There are no accounts and no trackers.', 'The page is hosted by GitHub, which sees that somebody visits it, as with any site.'],
      },
      {
        id: 'bans',
        question: 'Can I be banned for it?',
        answer: ['WingPainter does not change the game. It makes a folder for UserSkins, the place that the game itself has for the skins of its players.', 'The rules of the game are Gaijin\'s, and what you paint has to follow them.'],
      },
      {
        id: 'refused',
        question: 'The browser refuses the folder, or talks about an upload',
        answer: ['Browsers do not open some folders of the system. On the first screen, Other ways lets you drag the folder or choose it as files.', 'Some browsers call that an upload. Nothing is sent.'],
      },
    ],
  },
  {
    name: 'Your skin',
    questions: [
      {
        id: 'install',
        question: 'Where do I put what I download?',
        answer: ['Unzip it into War Thunder/UserSkins, and create UserSkins if it is not there.', 'In the game, open the aircraft, go to Customization, press refresh next to User skin and choose yours.'],
      },
      {
        id: 'not-in-game',
        question: 'It is not in the game',
        answer: ['Look inside UserSkins. The folder of the skin has to be right there, unzipped, with its .blk file and its images in it, and not inside another folder.', 'A skin only shows on its own aircraft. Open that one and press refresh next to User skin.'],
      },
      {
        id: 'others',
        question: 'Do other players see it?',
        answer: ['No. A skin of UserSkins only shows on your computer.', 'To show it to somebody, press Take a picture in the editor.'],
      },
      {
        id: 'kept',
        question: 'Where are my skins kept?',
        answer: ['In this browser, on this computer. Another browser does not have them, and they are gone if you clear its data.', 'In My skins, on the first screen, Save all my skins gives you one file with all of them, and Recover skins brings them back.'],
      },
    ],
  },
  {
    name: 'The aircraft',
    questions: [
      {
        id: 'aircraft',
        question: 'My aircraft is not there',
        answer: ['For now there are only aircraft of rank V and up, and only those that your game has. One that has just come to the game can take a while to be here.'],
        link: { text: 'What comes next', href: ROADMAP },
      },
      {
        id: 'tanks',
        question: 'Will there be tanks?',
        answer: ['Not yet. It is an idea for later, without a date: turrets, tracks and moving parts need a test first.'],
        link: { text: 'What comes next', href: ROADMAP },
      },
    ],
  },
];
