/**
 * 使用說明的英文版（和 strings.help.zh.ts 同樣的結構）。截圖用英文介面拍的 public/help/en/*.webp。
 * 快速上手的「」一樣是「畫成按鈕的字」，顯示時會拿掉。
 */
import { googleOnly } from '$brand';
import type { HelpStep, HelpTip } from './strings.help.zh';

export const helpIntro =
  'Participants join by scanning a QR code on their phones: no app, no sign-up. You run activities and results show up live on the big screen.';

export const helpToc = [
  { id: 'start', title: 'Five-minute start' },
  { id: 'activities', title: 'Nine activities' },
  { id: 'tools', title: 'Workshop tools' },
  { id: 'tips', title: 'Tips' },
  { id: 'faq', title: 'FAQ' },
];

export const helpSteps: HelpStep[] = [
  {
    img: 'create',
    alt: 'The new-session form in the console',
    title: 'Create a session',
    text: 'Sign in, give it a name and press “Create”. You can start from a built-in template.',
  },
  {
    img: 'console',
    alt: 'Host console: agenda on the left, preview in the middle, settings on the right',
    title: 'Plan your activities',
    text: 'Add activities on the left and edit questions on the right. Participants can’t see activities that aren’t open yet.',
  },
  {
    img: 'stage-wait',
    alt: 'Stage waiting screen with a big QR code on the left',
    title: 'Put it on the big screen',
    text: 'The console shows what’s on the big screen. Laptop on a projector: press “Present” for full screen, Esc to return. With a second screen, press “New window”.',
  },
  {
    img: 'join',
    phone: true,
    alt: 'Join screen on a phone, entering a name',
    title: 'Participants scan to join',
    text: 'Scan the QR code, type a name, and they’re in. Teaching online or sending it ahead? Press “🔗 Share join link” in the console and paste it into LINE or email; participants just tap it to join.',
  },
  {
    img: 'phone-poll',
    phone: true,
    alt: 'A poll question on a participant’s phone',
    title: 'Participants answer',
    text: 'Press “Open” and “Present this”; the question pops up on every phone.',
  },
  {
    img: 'stage-poll',
    alt: 'Poll bar chart on the stage',
    title: 'Results appear live',
    text: 'The stage updates instantly. When done, press “Close”, then “Reveal results”.',
  },
];

export const helpActivities: HelpStep[] = [
  {
    img: 'stage-poll',
    alt: 'Poll bar chart',
    title: '📊 Poll',
    text: 'Single or multiple choice, bar or donut chart.',
  },
  {
    img: 'act-wordcloud',
    alt: 'Word cloud',
    title: '☁️ Word cloud',
    text: 'The more people write a word, the bigger it gets.',
  },
  {
    img: 'act-opentext',
    alt: 'Wall of answer cards',
    title: '💬 Open question',
    text: 'Icebreakers and reflections; everyone writes a card.',
  },
  {
    img: 'act-scale',
    alt: 'Rating scale averages',
    title: '📏 Rating scale',
    text: 'Rate a few items from 1–5 and see the averages.',
  },
  {
    img: 'act-qa',
    alt: 'Q&A list with votes',
    title: '🙋 Q&A',
    text: 'Participants ask; “Me too” votes push questions up.',
  },
  {
    img: 'act-board',
    alt: 'Sticky notes on a three-column board',
    title: '🗒️ Sticky-note board',
    text: 'Sticky notes, pens and stickers, like Jamboard.',
  },
  {
    img: 'act-ranking',
    alt: 'Ranking results with average rank',
    title: '🔢 Ranking',
    text: 'Put options in order and see the average rank.',
  },
  {
    img: 'act-quadrant',
    alt: 'Quadrant scatter plot',
    title: '🎯 Quadrant',
    text: 'Place a dot on two axes, such as important × urgent.',
  },
  {
    img: 'act-quiz',
    alt: 'Quiz correct rate',
    title: '✅ Quiz',
    text: 'Reveal shows the correct rate; no leaderboard.',
  },
];

export const helpTools: HelpTip[] = [
  {
    id: 'wall',
    img: 'tool-wall-phone',
    phone: true,
    alt: 'Question wall on a phone, questions sorted by votes',
    title: '🙋 Anonymous question wall',
    points: [
      'Press “Ask” at the top, then “Open question wall”.',
      'Phones get an “Ask” button in the corner, available anytime.',
      'People tap “Me too”; popular questions rise to the top.',
      'Anonymous by default: not even you can see who asked.',
    ],
  },
  {
    id: 'wall-spot',
    img: 'tool-wall-spot',
    alt: 'One audience question enlarged on the stage',
    title: 'Show one question to answer',
    points: [
      'Press “Show on screen” on a question to enlarge it on the stage.',
      'After answering, press “Mark answered” and the stage hides it.',
      'Worried about silly questions? Turn on “Approve before showing”.',
    ],
  },
  {
    id: 'groups',
    img: 'tool-groups-stage',
    alt: 'Group list on the stage, one sticky note per group',
    title: '👥 Groups',
    points: [
      'Press “Groups” at the top, choose how many, press “Make groups”.',
      '“Mixed” puts people with different answers together; “Same answer together” does the opposite.',
      'Press “Show groups on screen” so everyone knows where to go.',
    ],
  },
  {
    id: 'groups-phone',
    img: 'tool-groups-phone',
    phone: true,
    alt: 'Phone shows “You are in Group 5” and teammates',
    title: 'Phones and group boards',
    points: [
      'Each phone shows its group number and teammates.',
      'Latecomers? Press “Add newcomers to groups”.',
      'Press “Create a group board”: one page per group, each group writes on its own page.',
    ],
  },
  {
    id: 'flow',
    img: 'tool-flow-stage',
    alt: 'A “Group discussion” step on the stage with a big 14:58 countdown',
    title: '⏱ Timer and agenda flow',
    points: [
      'Add “Agenda steps” (talk, discussion, break) with planned minutes.',
      'In class just press “Next ▶”: it moves on, starts the countdown and closes the poll you left.',
      'Need a quick timer? Press “Timer” and pick 3, 5 or 10 minutes. The running countdown sits at the front of the toolbar with “⏸ Pause”, “+1 min” and “Stop”.',
    ],
  },
  {
    id: 'flow-phone',
    img: 'tool-flow-phone',
    phone: true,
    alt: 'Countdown tag at the top of a phone',
    title: 'Phones show the countdown too',
    points: [
      'The countdown appears at the top of phones; no need to look up at the screen.',
      'The last 10 seconds bounce; sound comes only from the projector, never from phones.',
      'Want a ready-made flow? Choose the “3-hour workshop (with times)” template when creating a session.',
    ],
  },
  {
    id: 'timer-look',
    img: 'tool-timer-styles',
    alt: 'Six countdown styles: ring, hourglass, falling blocks, marble run, night city, flip clock',
    title: '🎨 Countdown styles',
    points: [
      'Pick a style under “Style” in the Timer window: ring, hourglass, falling blocks, marble run, night city or flip clock. The screen switches right away.',
      'Falling blocks, marble run and night city move the whole time and show progress: blocks fall faster, marbles fill to the line, all windows light up at the end.',
      'The numbers change color over time: green for the first half, yellow near the end, then red.',
      '“Position on screen” is full screen or one of four corners; in a corner you can choose small, medium or large.',
    ],
  },
  {
    id: 'timer-sound',
    img: 'tool-timer-settings',
    alt: 'Style, position, sound and rule settings in the Timer window',
    title: '🔔 Sound and auto-close',
    points: [
      'Turn “Ticking in the last 10 seconds” on or off. The time’s-up sound can be a bell, chime or whistle; press “Preview” to listen.',
      'Want background music? Choose “Calm” or “Upbeat”; it gets quieter in the last 10 seconds.',
      'Turn on “Close answers when time is up” to close the running poll or quiz at 0.',
      'If “🔊 Tap to turn on sound” appears on the projector screen, click the screen once (browsers require a click before playing sound).',
    ],
  },
  {
    id: 'cert',
    img: 'tool-cert',
    alt: 'Certificate settings: drag the name on the preview, resize with a slider',
    title: '🎓 Certificates and report',
    points: [
      'Press “Certificate” at the top and fill in organizer, hours, date and signer.',
      'Upload your own background, drag and resize the text right on the preview, then press “Publish”.',
      'You can require an activity, such as a feedback form, before people can download.',
      '“Download all certificates” saves one PDF with a page per person; page 2 of the activity report is a summary for organizers.',
    ],
  },
  {
    id: 'cert-phone',
    img: 'tool-cert-phone',
    phone: true,
    alt: 'Certificate window on a phone with a “Download certificate” button',
    title: 'Participants download their own',
    points: [
      'After you press “Publish”, phones show a “Download certificate” button.',
      'They check their name and save a PDF; in anonymous sessions they enter their real name here.',
      'They can still download after you end the session.',
    ],
  },
  {
    id: 'res',
    img: 'tool-res',
    alt: 'Files window: add a link or file, choose “Now” or “After class”, each item has “Push”',
    title: '📎 Files and feedback forms',
    points: [
      'Press “Files” at the top and paste a link (handouts, reading, a Google Form) or upload a PDF, Word, PowerPoint, Excel or image (up to 10 MB).',
      'Choose “Now” or “After class” for each one. After-class items appear only once the session ends.',
      'Add items before, during or after class. Use the pencil to edit, the arrows to reorder, or delete.',
    ],
  },
  {
    id: 'res-edit',
    img: 'tool-res-edit',
    alt: 'Files list with one item open for editing and up/down arrows',
    title: 'Edit and reorder',
    points: [
      'Typo or new link? Press the pencil, fix it, press “Save”; phones update too.',
      'Add a note such as “Homework is on page 3”; participants see it under the item.',
      'Use the arrows to put the most important item first.',
    ],
  },
  {
    id: 'res-push',
    img: 'tool-res-stage',
    alt: 'Full-screen “Feedback form” title and big QR code on the stage',
    title: 'Push: big QR on screen + pop-up on phones',
    points: [
      'Press “Push” next to an item to show its name and a big QR code on screen.',
      'Phones get a pop-up card too; “Open” goes straight to the form, no scanning.',
      'Press “Stop pushing” when done. The End session window also has “Open files” for a last feedback form.',
    ],
  },
  {
    id: 'res-phone',
    img: 'tool-res-phone',
    phone: true,
    alt: 'Pop-up card “Your host shared: Feedback form” and a “Files 3” button',
    title: 'The “Files” button on phones',
    points: [
      'Once you share something, a “Files” button with a count appears at the top of phones.',
      'They can open links and download files without leaving the current activity.',
    ],
  },
  {
    id: 'review',
    img: 'tool-review-phone',
    phone: true,
    alt: 'Review page: files, my answers and class results (word cloud)',
    title: '📚 After-class review page',
    points: [
      'After the session, participants who open the same join link or QR code land on the review page to download files and open links.',
      'It works on a new phone too, without entering a name. The original phone still sees its own answers and can download the certificate.',
      'Set it up at the bottom of the Files window: whether it’s open, for how long (7 days to a year), and which class results to share.',
    ],
  },
  {
    id: 'gallery',
    img: 'tool-gallery-stage',
    alt: 'Gallery on the stage: eight group posters with captions and star ratings',
    title: '🖼 Gallery (worksheets and work)',
    points: [
      'Add a “Gallery” to the agenda and say what to upload, e.g. “A photo of your group’s poster”. Work can be a photo or a link (slides, Canva, Padlet, video).',
      'The stage lays it out as a wall; “Enlarge on screen” shows one piece to the class, and links become a big QR code.',
      'Turn on peer rating: 1–5 stars, not for your own. Hide or delete anything inappropriate.',
    ],
  },
  {
    id: 'gallery-phone',
    img: 'tool-gallery-phone',
    phone: true,
    alt: 'A phone with a chosen photo and caption, ready to upload',
    title: 'Upload by photo or link',
    points: [
      'Participants press “Take or choose a photo”, add a caption and upload; for online work they switch to “Link”.',
      'Photos are shrunk on the phone first, so slow classroom Wi-Fi is fine. Open a picture to “Copy image” or “Download image”.',
      'The activity report sorts work by stars and saves it in the PDF.',
    ],
  },
  {
    id: 'gallery-link',
    img: 'tool-gallery-link',
    phone: true,
    alt: 'A phone on “Link” with a Padlet URL; a Canva link on the wall below',
    title: 'Online work: paste a link',
    points: [
      'Work on Canva, Padlet, Google Slides or video? Switch to “Link” and paste the URL.',
      'The wall shows the site name; tap to open. Photo entries can include a link too.',
      'When you press “Enlarge on screen”, a link becomes a big QR code for the class to scan.',
    ],
  },
];

export const helpTips: HelpTip[] = [
  {
    id: 'demo',
    img: 'demo',
    alt: 'Try-it-now page: three steps and the “Start the demo” button',
    title: 'Try it now (no sign-in)',
    points: [
      '“Try it now” on the home page needs no sign-in: press “Start the demo” to open a ready-made session as a demo host.',
      'Scan the big-screen QR code with your phone to join as a participant at the same time.',
      'Each visitor’s data is separate, nobody sees anyone else’s sessions, and it is deleted after 24 hours.',
      'The owner can show or hide it with “Show the try-it-now entry” on the Admin page.',
    ],
  },
  {
    id: 'find',
    img: 'find-sessions',
    alt: 'My sessions: search box, status filter, sort and “⋯” menu',
    title: 'Find a session',
    points: [
      'Type a name or join code at the top of “My sessions”.',
      'Tap “Live / Ended / Archived” to filter; “All” excludes archived.',
      'Sort by recently used, date created, name or participants; it’s remembered.',
      'Rename, duplicate, export, end, archive and delete live in the “⋯” menu on each row.',
    ],
  },
  {
    id: 'bigqr',
    img: 'stage-bigqr',
    alt: 'Full-screen QR code on the stage',
    title: 'Enlarge the QR code',
    points: [
      'Click the QR code on the stage to fill the screen.',
      'Controlling from your phone? Press “📱 Big QR” in the console.',
      'Click again to close.',
      'Can’t scan? Under the console preview there’s a “Join link”: press “Copy link” or “Share join link” to send it.',
    ],
  },
  {
    id: 'pulse',
    img: 'phone-pulse',
    phone: true,
    alt: 'Pace check and reactions on a phone',
    title: 'Pace check and reactions',
    points: [
      'Participants can tap “Got it / Bit fast / Lost” anytime.',
      'The console shows counts at the top and turns yellow when 20% or more find it too fast.',
      'Reactions float up from the bottom of the stage.',
    ],
  },
  {
    id: 'pick',
    img: 'stage-pick',
    alt: 'A picked name shown on the stage',
    title: 'Random pick',
    points: ['Press “🎲 Pick” to choose someone online at random.', 'Nobody is picked twice by default.'],
  },
  {
    id: 'report',
    img: 'report',
    alt: 'Whole-session activity report',
    title: 'Export and report',
    points: [
      'Press “End session” in the console: enable certificates, download the PDF report or Excel, then end.',
      'Once ended (also when you end or archive it from My sessions), the screen and phones close the board or other activity, the Q&A wall, timer and group list and show the end screen, and “Next” is hidden. To run more activities, timers or picks, press Reopen first (the Q&A wall comes back too).',
      'Excel has one sheet per activity with everyone’s responses.',
      'Save the agenda as a template to reuse next time.',
    ],
  },
];

export const helpFaq: { q: string; a: string }[] = [
  {
    q: 'Someone can’t connect?',
    a: 'Ask them to try mobile data. Some school or office networks block live connections.',
  },
  { q: 'What if someone disconnects?', a: 'They reconnect automatically; answers already sent are kept.' },
  { q: 'How many people can join?', a: '100 people at once in one session runs smoothly.' },
  {
    q: 'Anonymous or named?',
    a: 'Choose when creating the session; it can’t be changed later. In anonymous sessions even you can’t see real names.',
  },
  {
    q: 'Can I co-host?',
    a: 'Create an invite link on the “Session” tab and send it. Co-hosts can’t delete the session.',
  },
  {
    q: 'Stage link leaked?',
    a: 'On the “Session” tab press “Reset stage link”; the old link stops working at once.',
  },
  {
    q: 'Worried about inappropriate posts?',
    a: 'Set blocked words on the “Session” tab; matching posts are hidden until you decide.',
  },
  {
    q: 'Text too small for participants?',
    a: 'They can switch A / A+ / A++ at the top right of their screen.',
  },
  {
    q: 'Can I share files after class?',
    a: 'Yes. Keep adding to “Files” after ending; participants see them on the review page via the same join link.',
  },
  {
    q: 'Typo in the session name?',
    a: 'Press the pencil next to the name in the console, or choose “Rename” in the “⋯” menu in “My sessions”. Phones, the stage and reports all update.',
  },
  {
    q: 'Can participants copy content?',
    a: 'Yes. Questions, answers and files can be long-pressed and copied; gallery images can be copied or downloaded.',
  },
  {
    q: 'Is there an English interface?',
    a: 'Yes, everywhere. Tap “EN” / “中” at the top right of any page; participants and hosts choose separately, and the stage follows the host console on the same computer.',
  },
  {
    q: 'No account yet. Can I try it first?',
    a: 'Yes. Press “Try it now” on the home page to run a whole session as a demo host without signing in; the data is deleted after 24 hours.',
  },
  { q: 'The site was updated?', a: 'When an update bar appears at the bottom, tap it.' },
];

export const quickSteps: HelpStep[] = [
  {
    img: 'qs-1',
    alt: 'Host sign-in screen with “Sign in with Google” highlighted',
    title: 'Sign in',
    text: googleOnly
      ? `Open ${location.host}/host and press 「Sign in with Google」. Your email must be on the approved list; ask the admin.`
      : `Open ${location.host}/host, type the passcode from your admin and press 「Sign in」. If the site uses Google, press 「Sign in with Google」.`,
  },
  {
    img: 'qs-2',
    alt: 'New-session form with a name and template filled in and “Create” highlighted',
    title: 'Create a session',
    text: 'Enter a name, pick a template (or start blank), and press 「Create」.',
  },
  {
    img: 'qs-3',
    alt: 'Activity menu after pressing “Add activity”',
    title: 'Plan activities',
    text: 'Press 「Add activity」 on the left, choose poll, word cloud, board…, and edit on the right. Participants can’t see it until it’s open.',
  },
  {
    img: 'qs-4',
    alt: 'Big QR code on the projector next to a phone’s join screen',
    title: 'Present to the room',
    text: 'Connect to the projector and press 「Present」 for full screen. Participants scan the QR code and press 「Join」.',
  },
  {
    img: 'qs-5',
    alt: 'Console with “Open & present” highlighted, the poll already on a phone',
    title: 'Start interacting',
    text: 'Click an activity on the left and press 「Open & present」; it pops up on phones and results go live on screen. With a planned flow, just keep pressing 「Next ▶」.',
  },
  {
    img: 'qs-6',
    alt: 'End session window: 1 certificate, 2 download report, 3 end session',
    title: 'Wrap up',
    text: 'Press the red 「End session」 at the top right and follow the steps: enable certificates → download the report → end.',
  },
];
