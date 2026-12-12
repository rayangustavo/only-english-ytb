import type { PlayerMetadataDTO } from '../../src/core/types';

export const enMultiAudioEnLocale: PlayerMetadataDTO = {
  videoId: 'd56mG7DezGs',
  channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA',
  defaultAudioTrackIndex: 2,
  captionAudioTracks: [
    { audioTrackId: 'es-US.10' },
    { audioTrackId: 'pt-BR.10' },
    { audioTrackId: 'en-US.4' },
  ],
  streamingAudioTracks: [
    { id: 'hi.3', audioIsDefault: false },
    { id: 'pt-BR.10', audioIsDefault: false, isAutoDubbed: true },
    { id: 'en-US.4', audioIsDefault: true },
  ],
  captionTracks: [{ vssId: 'a.en', languageCode: 'en', kind: 'asr' }],
};

export const enMultiAudioPtLocale: PlayerMetadataDTO = {
  videoId: 'd56mG7DezGs',
  channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA',
  defaultAudioTrackIndex: 1,
  captionAudioTracks: [{ audioTrackId: 'pt-BR.10' }, { audioTrackId: 'en-US.4' }],
  streamingAudioTracks: [
    { id: 'pt-BR.10', audioIsDefault: true, isAutoDubbed: true },
    { id: 'en-US.4', audioIsDefault: false },
  ],
  captionTracks: [{ vssId: 'a.en', languageCode: 'en', kind: 'asr' }],
};

export const ptShortAutoDubbedEn: PlayerMetadataDTO = {
  videoId: '77QG4eYW9s0',
  channelId: 'UC0000000000000000000001',
  defaultAudioTrackIndex: 2,
  captionAudioTracks: [
    { audioTrackId: 'es-US.10' },
    { audioTrackId: 'en-US.10' },
    { audioTrackId: 'pt-BR.4' },
  ],
  streamingAudioTracks: [
    { id: 'en-US.10', audioIsDefault: true, isAutoDubbed: true },
    { id: 'es-US.10', audioIsDefault: false, isAutoDubbed: true },
    { id: 'pt-BR.4', audioIsDefault: false },
  ],
  captionTracks: [
    { vssId: 'a.en', languageCode: 'en', kind: 'asr' },
    { vssId: 'a.pt', languageCode: 'pt', kind: 'asr' },
    { vssId: 'a.es', languageCode: 'es', kind: 'asr' },
  ],
};

export const enCreatorDubbed: PlayerMetadataDTO = {
  videoId: '0e3GPea1Tyg',
  channelId: 'UCX6OQ3DkcsbYNE6H8uQQuVA',
  defaultAudioTrackIndex: 2,
  captionAudioTracks: [
    { audioTrackId: 'pt.3' },
    { audioTrackId: 'es.3' },
    { audioTrackId: 'en-US.4' },
  ],
  streamingAudioTracks: [
    { id: 'pt.3', audioIsDefault: false },
    { id: 'es.3', audioIsDefault: false },
    { id: 'en-US.4', audioIsDefault: true },
  ],
  captionTracks: [
    { vssId: '.en', languageCode: 'en' },
    { vssId: 'a.en', languageCode: 'en', kind: 'asr' },
    { vssId: '.pt', languageCode: 'pt' },
  ],
};

export const ptSingleAudioAsr: PlayerMetadataDTO = {
  videoId: '-VeVq64Fgw0',
  channelId: 'UC0000000000000000000002',
  defaultAudioTrackIndex: 0,
  captionAudioTracks: [{}],
  streamingAudioTracks: [],
  captionTracks: [{ vssId: 'a.pt', languageCode: 'pt', kind: 'asr' }],
};

export const enSingleAudioAsr: PlayerMetadataDTO = {
  videoId: 'JQ9DVTD6fGw',
  channelId: 'UCsBjURrPoezykLs9EqgamOA',
  defaultAudioTrackIndex: 0,
  captionAudioTracks: [{}],
  streamingAudioTracks: [],
  captionTracks: [{ vssId: 'a.en', languageCode: 'en', kind: 'asr' }],
};

export const enManualCaptionsOnly: PlayerMetadataDTO = {
  videoId: 'jNQXAC9IVRw',
  channelId: 'UC4QobU6STFB0P71PMvOGN5A',
  defaultAudioTrackIndex: 0,
  captionAudioTracks: [{}],
  streamingAudioTracks: [],
  captionTracks: [
    { vssId: '.en', languageCode: 'en' },
    { vssId: '.de', languageCode: 'de' },
  ],
};

export const enManualPlusSingleAsr: PlayerMetadataDTO = {
  videoId: 'dQw4w9WgXcQ',
  channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
  defaultAudioTrackIndex: 0,
  captionAudioTracks: [{}],
  streamingAudioTracks: [],
  captionTracks: [
    { vssId: '.en', languageCode: 'en' },
    { vssId: 'a.en', languageCode: 'en', kind: 'asr' },
    { vssId: '.de-DE', languageCode: 'de-DE' },
    { vssId: '.pt-BR', languageCode: 'pt-BR' },
    { vssId: '.ja', languageCode: 'ja' },
  ],
};
