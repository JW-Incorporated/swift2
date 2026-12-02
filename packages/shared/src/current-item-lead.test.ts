import { describe, expect, it } from 'vitest';
import { leadFlags } from './current-item-lead';

// Real live-feed rows (2026-11-18 and 2026-12-02).
const SPOTIFY = 'Spotify Wrapped 2026: Taylor ranks second globally behind Bad Bunny';
const AIRPLAY = "Taylor's 'Patient Zero' ties Rihanna for most Pop Airplay top 10s as it climbs to No. 10";
const KOLEK = "Knicks guard Tyler Kolek reportedly walks back his 'fakest fan' jab at Taylor and sings 'Blank Space'";
const CHARITY = 'Charity post shares a new photo of Taylor and Travis Kelce and says wedding guests were asked to donate instead of gifting';

describe('leadFlags', () => {
  it('flags a teaser that withholds the headline news', () => {
    expect(leadFlags(SPOTIFY, "The year-end streaming recaps are rolling in, and they do not tell the same story about Taylor's year. One service puts her at the very top.")).toEqual(['lead_withholds_headline_news']);
    expect(leadFlags(AIRPLAY, "A song that started its run at the very top has been taking the long road on pop radio. For fans who watched her sit one short of the all-time mark for months, this is the chart move they were refreshing for.")).toEqual(['lead_withholds_headline_news', 'lead_for_fans_who_opener']);
  });

  it('does not flag a lead whose first sentence states the news', () => {
    expect(leadFlags(AIRPLAY, "Taylor now shares the all-time record for Pop Airplay top 10s with Rihanna, after 'Patient Zero' broke into the upper tier of radio play this week. The song opened at the top of the Hot 100.")).toEqual([]);
    expect(leadFlags(KOLEK, "The Knicks' Tyler Kolek is said to have made peace after calling Taylor the 'fakest fan' on a video-game stream. Taylor has been a familiar face courtside at Knicks games.")).toEqual([]);
    expect(leadFlags(CHARITY, 'Taylor and Travis wanted donations, not presents: a small-town animal charity says their wedding guests were asked to give to good causes. It posted a fresh photo of the couple.')).toEqual([]);
  });

  it('accepts spelled-out numbers and ordinals as the news', () => {
    expect(leadFlags(SPOTIFY, 'Spotify has Taylor second in the world for the year, behind Bad Bunny. Amazon Music names her its top artist.')).toEqual([]);
  });

  it('flags a fan-address opener, a gushing closer and a question opener', () => {
    expect(leadFlags(KOLEK, "Tyler Kolek sang 'Blank Space' after his jab. For Swifties who remember her courtside, the turnaround is too good to ignore.")).toEqual(['lead_for_fans_who_opener', 'lead_gush:too good to ignore']);
    expect(leadFlags(KOLEK, "Is Tyler Kolek a Swiftie now? He sang 'Blank Space' after the jab.")).toEqual(['lead_question_opener']);
  });

  it('returns nothing for a headline without anchors', () => {
    expect(leadFlags('the week in music', 'A quiet week for everyone.')).toEqual([]);
  });
});
