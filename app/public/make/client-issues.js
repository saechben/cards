// Both sides accept only these categories. No transcripts, error messages,
// SDP, model events or other caller-supplied detail belongs in diagnostics.
export const clientIssues=Object.freeze([
 'runtime','promise','storage','photo','voice','dictation','chat','generate','edit','reader','network',
 'voice_connect','voice_transport','voice_transcript','voice_provider','voice_reply_timeout',
 'voice_review_timeout','voice_microphone','voice_playback','voice_limit','voice_event'
])
