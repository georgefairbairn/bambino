import type React from 'react';
import { Composition, Still } from 'remotion';
import {
  AD_FORMATS,
  COMPOSITION_IDS,
  DURATION_IN_FRAMES,
  FORMAT_SIZES,
  FPS,
  PACE_FRAMES,
  type Pace,
} from './compositions';
import { PREVIEW_FRAMES, PREVIEW_ID, PREVIEW_SIZE } from './app-preview';
import { AppPreview } from './AppPreview';
import { MatchStory } from './MatchStory';
import { BrandPost } from './posts/BrandPost';
import { ListPost, VictoriaPost } from './posts/ListPost';
import { SpotlightPost } from './posts/SpotlightPost';
import { TipPost } from './posts/TipPost';
import { VersusPost } from './posts/VersusPost';
import { COUNTRIES_FRAMES, CountriesReel } from './reels/CountriesReel';
import { KEEP_OR_PASS_FRAMES, KeepOrPassReel } from './reels/KeepOrPassReel';
import { NAME_OF_WEEK_FRAMES, NameOfWeekReel } from './reels/NameOfWeekReel';
import { DECKS, type DeckId, ListSlide } from './shorts/ListSlide';
import { TWO_PHONE_SHORTS, TwoPhoneShort, type TwoPhoneProps, twoPhoneFrames } from './shorts/TwoPhoneShort';

export const RemotionRoot: React.FC = () => (
  <>
    {AD_FORMATS.map((format) => (
      <Composition
        key={format}
        id={COMPOSITION_IDS[format]}
        component={MatchStory}
        durationInFrames={DURATION_IN_FRAMES}
        fps={FPS}
        width={FORMAT_SIZES[format].width}
        height={FORMAT_SIZES[format].height}
        defaultProps={{ format, pace: 'full' as Pace }}
        // Render with --props='{"pace":"short"}' for the 15s cut.
        calculateMetadata={({ props }) => ({ durationInFrames: PACE_FRAMES[props.pace ?? 'full'] })}
      />
    ))}
    {/* App Store app preview, a screen capture with captions. See src/app-preview.ts. */}
    <Composition
      id={PREVIEW_ID}
      component={AppPreview}
      durationInFrames={PREVIEW_FRAMES}
      fps={FPS}
      width={PREVIEW_SIZE.width}
      height={PREVIEW_SIZE.height}
    />
    {/* Instagram feed posts, 4:5. See src/posts/data.ts for the grid. */}
    <Still id="Post-Brand" component={BrandPost} width={1080} height={1350} />
    <Still
      id="Post-List"
      component={ListPost}
      width={1080}
      height={1350}
      defaultProps={{ list: 'rising-girls' as const }}
    />
    {(['girls', 'boys'] as const).map((sex) => (
      <Still key={sex} id={`Post-Victoria-${sex}`} component={VictoriaPost} width={1080} height={1350} defaultProps={{ sex }} />
    ))}
    <Still
      id="Post-Spotlight"
      component={SpotlightPost}
      width={1080}
      height={1350}
      defaultProps={{ id: 'juniper' as const }}
    />
    <Still
      id="Post-Tips"
      component={TipPost}
      width={1080}
      height={1350}
      defaultProps={{ id: 'name-tests' as const }}
    />
    <Still
      id="Post-Versus"
      component={VersusPost}
      width={1080}
      height={1350}
      defaultProps={{ id: 'hazel-ivy' as const }}
    />
    {/* Organic Instagram and Facebook Reels, 9:16. See src/reels/data.ts. */}
    <Composition id="Reel-Countries" component={CountriesReel} durationInFrames={COUNTRIES_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="Reel-NameOfWeek" component={NameOfWeekReel} durationInFrames={NAME_OF_WEEK_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="Reel-KeepOrPass" component={KeepOrPassReel} durationInFrames={KEEP_OR_PASS_FRAMES} fps={FPS} width={1080} height={1920} />
    {/* Daily short videos for TikTok, Reels and Shorts, 9:16 with sound. See src/shorts/ and the social-content skill. */}
    {Object.entries(TWO_PHONE_SHORTS).map(([id, props]) => (
      <Composition
        key={id}
        id={`Short-${id}`}
        component={TwoPhoneShort as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={twoPhoneFrames(props.rounds.length, (props as TwoPhoneProps).fastOpen)}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={props as TwoPhoneProps as unknown as Record<string, unknown>}
      />
    ))}
    {/* Slideshow for TikTok photo mode and Instagram carousels: render each slide with --props='{"slide":n}'. */}
    {Object.keys(DECKS).map((deck) => (
      <Still key={deck} id={`Slide-${deck}`} component={ListSlide} width={1080} height={1920} defaultProps={{ deck: deck as DeckId, slide: 0 }} />
    ))}
  </>
);
