/** Default emoji IDs shown in the picker (order matters). */
export const DEFAULT_EMOJI_IDS: readonly string[] = [
	'rolling_on_the_floor_laughing',
	'red_heart',
	'flushed_face',
	'pleading_face',
	'face_with_symbols_on_mouth',
	'thumbs_up',
	'thinking_face',
	'fire',
	'broken_heart',
	'party_popper',
	'face_screaming_in_fear',
	'dizzy_face',
	'melting_face',
	'pinched_fingers',
	'eyes',
	'two_hearts',
	'grinning_face_with_smiling_eyes',
	'face_with_raised_eyebrow',
	'pouting_face',
	'love_you_gesture',
	'hundred_points',
	'pink_heart',
	'smiling_face_with_halo',
	'nerd_face',
	'angry_face',
	'face_with_peeking_eye',
	'index_pointing_at_the_viewer',
	'heart_exclamation',
	'smiling_face_with_heart_eyes',
	'ghost',
	'sleeping_face',
	'face_with_tears_of_joy',
	'loudly_crying_face',
	'skull',
	'folded_hands'
];

/**
 * Unicode emoji -> pack emoji id.
 * Used to auto-replace default phone emojis with animated pack versions.
 * Includes common variants (with/without variation selector).
 */
export const UNICODE_TO_EMOJI_ID: ReadonlyMap<string, string> = new Map<string, string>([
	['🤣', 'rolling_on_the_floor_laughing'],
	['❤️', 'red_heart'],
	['❤', 'red_heart'],
	['😳', 'flushed_face'],
	['🥺', 'pleading_face'],
	['🤬', 'face_with_symbols_on_mouth'],
	['👍', 'thumbs_up'],
	['🤔', 'thinking_face'],
	['🔥', 'fire'],
	['💔', 'broken_heart'],
	['🎉', 'party_popper'],
	['😱', 'face_screaming_in_fear'],
	['😵', 'dizzy_face'],
	['🫠', 'melting_face'],
	['🤏', 'pinched_fingers'],
	['👀', 'eyes'],
	['💕', 'two_hearts'],
	['😄', 'grinning_face_with_smiling_eyes'],
	['🤨', 'face_with_raised_eyebrow'],
	['😡', 'pouting_face'],
	['🤟', 'love_you_gesture'],
	['💯', 'hundred_points'],
	['🩷', 'pink_heart'],
	['😇', 'smiling_face_with_halo'],
	['🤓', 'nerd_face'],
	['🤮', 'face_vomiting'],
	['🫣', 'face_with_peeking_eye'],
	['🫵', 'index_pointing_at_the_viewer'],
	['❣️', 'heart_exclamation'],
	['❣', 'heart_exclamation'],
	['😍', 'smiling_face_with_heart_eyes'],
	['👻', 'ghost'],
	['😴', 'sleeping_face'],
	['😂', 'face_with_tears_of_joy'],
	['😭', 'loudly_crying_face'],
	['💀', 'skull'],
	['🙏', 'folded_hands'],
	// common extras
	['😀', 'grinning_face'],
	['😃', 'grinning_face_with_big_eyes'],
	['😅', 'grinning_face_with_sweat'],
	['😁', 'beaming_face_with_smiling_eyes'],
	['😆', 'grinning_squinting_face'],
	['😇', 'smiling_face_with_halo'],
	['🙂', 'slightly_smiling_face'],
	['🙃', 'upside_down_face'],
	['😉', 'winking_face'],
	['😊', 'smiling_face_with_smiling_eyes'],
	['🥰', 'smiling_face_with_hearts'],
	['😘', 'face_blowing_a_kiss'],
	['😋', 'face_savoring_food'],
	['😜', 'winking_face_with_tongue'],
	['🤪', 'zany_face'],
	['😝', 'squinting_face_with_tongue'],
	['🤑', 'money_mouth_face'],
	['🤗', 'smiling_face_with_open_hands'],
	['🤭', 'face_with_hand_over_mouth'],
	['🫢', 'face_with_open_eyes_and_hand_over_mouth'],
	['🤫', 'shushing_face'],
	['🤐', 'zipper_mouth_face'],
	['😐', 'neutral_face'],
	['😑', 'expressionless_face'],
	['😶', 'face_without_mouth'],
	['😏', 'smirking_face'],
	['😒', 'unamused_face'],
	['🙄', 'face_with_rolling_eyes'],
	['😬', 'grimacing_face'],
	['😮‍💨', 'face_exhaling'],
	['😌', 'relieved_face'],
	['😔', 'pensive_face'],
	['😪', 'sleepy_face'],
	['🤤', 'drooling_face'],
	['😷', 'face_with_medical_mask'],
	['🤒', 'face_with_thermometer'],
	['🤕', 'face_with_head_bandage'],
	['🤢', 'nauseated_face'],
	['🤮', 'face_vomiting'],
	['🤧', 'sneezing_face'],
	['🥵', 'hot_face'],
	['🥶', 'cold_face'],
	['🥴', 'woozy_face'],
	['😵‍💫', 'face_with_spiral_eyes'],
	['🤯', 'exploding_head'],
	['🤠', 'cowboy_hat_face'],
	['🥳', 'partying_face'],
	['🥸', 'disguised_face'],
	['😎', 'smiling_face_with_sunglasses'],
	['🧐', 'face_with_monocle'],
	['😕', 'confused_face'],
	['🫤', 'face_with_diagonal_mouth'],
	['😟', 'worried_face'],
	['🙁', 'slightly_frowning_face'],
	['☹️', 'frowning_face'],
	['☹', 'frowning_face'],
	['😮', 'face_with_open_mouth'],
	['😯', 'hushed_face'],
	['😲', 'astonished_face'],
	['😧', 'anguished_face'],
	['😦', 'frowning_face_with_open_mouth'],
	['😨', 'fearful_face'],
	['😰', 'anxious_face_with_sweat'],
	['😥', 'sad_but_relieved_face'],
	['😢', 'crying_face'],
	['😓', 'downcast_face_with_sweat'],
	['😩', 'weary_face'],
	['😫', 'tired_face'],
	['🥱', 'yawning_face'],
	['😤', 'face_with_steam_from_nose'],
	['😠', 'angry_face'],
	['😈', 'smiling_face_with_horns'],
	['👿', 'angry_face_with_horns'],
	['🤡', 'clown_face'],
	['💩', 'pile_of_poo'],
	['👋', 'waving_hand'],
	['🤚', 'raised_back_of_hand'],
	['🖐️', 'hand_with_fingers_splayed'],
	['🖐', 'hand_with_fingers_splayed'],
	['✋', 'raised_hand'],
	['👌', 'ok_hand'],
	['🤌', 'pinched_fingers'],
	['✌️', 'victory_hand'],
	['✌', 'victory_hand'],
	['🤞', 'crossed_fingers'],
	['🤙', 'call_me_hand'],
	['👈', 'backhand_index_pointing_left'],
	['👉', 'backhand_index_pointing_right'],
	['👆', 'backhand_index_pointing_up'],
	['👇', 'backhand_index_pointing_down'],
	['☝️', 'index_pointing_up'],
	['☝', 'index_pointing_up'],
	['👎', 'thumbs_down'],
	['✊', 'raised_fist'],
	['👊', 'oncoming_fist'],
	['👏', 'clapping_hands'],
	['🙌', 'raising_hands'],
	['🤝', 'handshake'],
	['💪', 'flexed_biceps'],
	['🫶', 'heart_hands'],
	['💋', 'kiss_mark'],
	['💘', 'heart_with_arrow'],
	['💝', 'heart_with_ribbon'],
	['💖', 'sparkling_heart'],
	['💗', 'growing_heart'],
	['💓', 'beating_heart'],
	['💞', 'revolving_hearts'],
	['💟', 'heart_decoration'],
	['❣', 'heart_exclamation'],
	['💜', 'purple_heart'],
	['🧡', 'orange_heart'],
	['💛', 'yellow_heart'],
	['💚', 'green_heart'],
	['💙', 'blue_heart'],
	['🩵', 'light_blue_heart'],
	['🤎', 'brown_heart'],
	['🖤', 'black_heart'],
	['🩶', 'grey_heart'],
	['🤍', 'white_heart'],
	['💤', 'zzz'],
	['💥', 'collision'],
	['💫', 'dizzy'],
	['💦', 'sweat_droplets'],
	['💨', 'dashing_away'],
	['🎊', 'confetti_ball'],
	['✨', 'sparkles'],
	['⭐', 'star'],
	['🌟', 'glowing_star'],
	['⚡', 'high_voltage'],
	['☀️', 'sun'],
	['☀', 'sun'],
	['🌈', 'rainbow'],
	['☁️', 'cloud'],
	['☁', 'cloud'],
	['❄️', 'snowflake'],
	['❄', 'snowflake']
]);

const EMOJI_IDS_SET = new Set<string>(DEFAULT_EMOJI_IDS);

export function isDefaultEmoji(id: string): boolean {
	return EMOJI_IDS_SET.has(id);
}

export function emojiIdFromUnicode(text: string): string | null {
	const trimmed = text.trim();
	if (!trimmed) return null;
	return UNICODE_TO_EMOJI_ID.get(trimmed) ?? null;
}

export function isSingleEmojiText(text: string): string | null {
	return emojiIdFromUnicode(text);
}

export const EMOJI_ID_TO_UNICODE: ReadonlyMap<string, string> = (() => {
	const m = new Map<string, string>();
	for (const [unicode, id] of UNICODE_TO_EMOJI_ID) {
		if (!m.has(id)) m.set(id, unicode);
	}
	return m;
})();

export function unicodeFromEmojiId(id: string): string | null {
	return EMOJI_ID_TO_UNICODE.get(id) ?? null;
}

function normalizeEmojiSegment(seg: string): string {
	// Try as-is, then without variation selectors.
	if (UNICODE_TO_EMOJI_ID.has(seg)) return seg;
	const stripped = seg.replace(/️|︎/g, '');
	if (UNICODE_TO_EMOJI_ID.has(stripped)) return stripped;
	const withVs = stripped + '️';
	if (UNICODE_TO_EMOJI_ID.has(withVs)) return withVs;
	return seg;
}

export function extractMappedEmojiIds(text: string): string[] | null {
	const trimmed = text.trim();
	if (!trimmed) return null;
	const segments: string[] =
		typeof Intl !== 'undefined' && 'Segmenter' in Intl
			? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(trimmed)].map(
					(s) => s.segment
				)
			: Array.from(trimmed);
	const ids: string[] = [];
	for (const seg of segments) {
		if (seg === ' ' || seg === '\n' || seg === '\t' || seg === '\r') continue;
		const normalized = normalizeEmojiSegment(seg);
		const id = UNICODE_TO_EMOJI_ID.get(normalized);
		if (!id) return null;
		ids.push(id);
	}
	return ids.length > 0 ? ids : null;
}
