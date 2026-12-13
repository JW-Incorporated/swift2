'use client';

import { lazyWithRetry } from './lazy-with-retry';
import { ReaderRoot, type ReaderSlots } from '@swift2/ui/reader/shell/ReaderShell';
import { WebReaderSnapshotProvider } from '@/lib/longlive/reader-snapshot-provider';
import { EraStream } from './EraStream';
import { ThreadsMode } from './ThreadsMode';
import { MoodChat } from './MoodChat';
import { ClownChatSection } from '@swift2/ui/reader/clown/ClownChatSection';
import { CLOWN_EXTENSIONS } from '@/lib/longlive/clown-extensions';
import { EraSelector } from './EraSelector';
import { MomentDetail } from './MomentDetail';
import { TrackGuide } from './TrackGuide';
import { TrackDetail } from './TrackDetail';
import { TheoryGuide } from './TheoryGuide';
import { ShareFallbackToast } from './ShareFallbackToast';
import { SearchOverlay } from './SearchOverlay';
import { HomeFooter } from '@/components/findable/HomeFooter';
import { FeedbackButton } from './FeedbackButton';
import { CommunitySection } from './CommunitySection';
const MerchSection = lazyWithRetry(() => import('./MerchSection').then((module) => module.MerchSection));

function WebClownChat() {
  return <ClownChatSection extensions={CLOWN_EXTENSIONS} />;
}

const slots: ReaderSlots = {
  surfaces: {
    era: EraStream,
    threads: ThreadsMode,
    mood: MoodChat,
    clownbot: WebClownChat,
    community: CommunitySection,
    merch: MerchSection,
  },
  overlays: [
    EraSelector,
    TrackGuide,
    TrackDetail,
    TheoryGuide,
    MomentDetail,
    ShareFallbackToast,
    SearchOverlay,
  ],
  footer: HomeFooter,
  floating: FeedbackButton,
  fallback: EraStream,
};

export const WEB_READER_SLOTS = slots;

export function LongLive() {
  return (
    <WebReaderSnapshotProvider>
      <ReaderRoot slots={slots} />
    </WebReaderSnapshotProvider>
  );
}
