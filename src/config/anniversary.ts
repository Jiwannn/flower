export interface FlowerNote {
  species: string;
  message: string;
}

export interface AnniversaryConfig {
  recipientName: string;
  senderName: string;
  giftLabel: string;
  giftDateLabel: string;
  tagSubtitle: string;
  gateTitle: string;
  gateSubtitle: string;
  headline: string;
  letterSalutation: string;
  letterParagraphs: string[];
  letterClosing: string;
  flowerNotes: FlowerNote[];
}

export const ANNIVERSARY_CONFIG: AnniversaryConfig = {
  recipientName: 'My Love',
  senderName: 'Yours Always',
  giftLabel: 'A Surprise Gift',
  giftDateLabel: 'For You',
  tagSubtitle: 'A Surprise Gift',
  gateTitle: 'Before You Open Your Gift…',
  gateSubtitle: 'Record a short video or voice message first.',
  headline: 'A Surprise Gift',
  letterSalutation: 'My loves,',
  letterParagraphs: [
    'Salamat sa tanang katawa, kalipay, ug gugma nga imong gihatag kanako matag adlaw.',
    'Ang tinuod nga buwak malaya ra, maong naghimo ko ani nga para dili gyud malaya sama sa akong gugma kanimo. Bisan unsang adlawa, ikaw ra gihapon akong pilion.',
    'Salamat sa imong pag-uban kanako sa tanang panahon, sa kalipay ug kasakit. Ikaw ang akong kalipay, akong kalinaw, ug akong paboritong dapit.',
    'Bisan asa pa man ta dad-on sa kinabuhi, gusto ko nga ikaw ra gihapon ang akong kauban.',
    'Gugma ko kanimo labaw pa sa bisan unsang pulong nga akong masulti.',
    'Karon ug sa tanang panahon, ikaw ra gihapon ang akong pilion.',
  ],
  letterClosing: 'ako rani si octavio mapagmahal,',
  flowerNotes: [
    {
      species: 'Eternal Heart Rose',
      message: 'You are the best thing that has ever happened to me.',
    },
    {
      species: 'Velvet Crimson Rose',
      message: 'Thank you for every day filled with your smile.',
    },
    {
      species: 'Sarah Bernhardt Peony',
      message: 'You are my peace and my favorite place.',
    },
    {
      species: 'Stargazer Lily',
      message: 'Wherever life takes us, I always want it to be with you.',
    },
    {
      species: 'Peach Ranunculus',
      message: 'I love you more than words can ever say.',
    },
    {
      species: 'Ivory Champagne Rose',
      message: 'Today and always, it will always be you.',
    },
  ],
};
