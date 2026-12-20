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
	const stripped = seg.replace(/\uFE0F|\uFE0E/g, '');
	if (UNICODE_TO_EMOJI_ID.has(stripped)) return stripped;
	const withVs = stripped + '\uFE0F';
	if (UNICODE_TO_EMOJI_ID.has(withVs)) return withVs;
	// Strip skin tone modifiers and try base emoji.
	const noTone = stripped.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '');
	if (noTone && noTone !== stripped) {
		if (UNICODE_TO_EMOJI_ID.has(noTone)) return noTone;
		const noToneVs = noTone + '\uFE0F';
		if (UNICODE_TO_EMOJI_ID.has(noToneVs)) return noToneVs;
	}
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

export const RU_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
	rolling_on_the_floor_laughing: ['смех', 'ржу', 'хаха', 'смешно', 'лол'],
	red_heart: ['сердце', 'любовь', 'красное'],
	pleading_face: ['умоляю', 'пожалуйста', 'грусть', 'милый'],
	face_with_symbols_on_mouth: ['мат', 'злой', 'ругательство'],
	thumbs_up: ['класс', 'лайк', 'хорошо', 'ок', 'палец вверх'],
	thinking_face: ['думаю', 'хмм', 'вопрос'],
	fire: ['огонь', 'жар', '🔥'],
	broken_heart: ['разбитое сердце', 'грусть'],
	party_popper: ['праздник', 'ура', 'поздравляю'],
	face_screaming_in_fear: ['страх', 'крик', 'ужас'],
	flushed_face: ['смущение', 'ой', 'краснею'],
	melting_face: ['таю', 'жара'],
	pinched_fingers: ['щепотка', 'что'],
	eyes: ['глаза', 'смотрю'],
	two_hearts: ['сердечки', 'любовь'],
	grinning_face_with_smiling_eyes: ['улыбка', 'радость', 'счастье'],
	face_with_raised_eyebrow: ['скепсис', 'что?', 'бровь'],
	pouting_face: ['злой', 'бесит'],
	love_you_gesture: ['рок', 'люблю', 'жест'],
	hundred_points: ['100', 'сотка', 'точно'],
	pink_heart: ['розовое сердце', 'любовь'],
	smiling_face_with_halo: ['ангел', 'святой'],
	nerd_face: ['ботан', 'умный', 'очки'],
	angry_face: ['злой', 'сердитый'],
	face_with_peeking_eye: ['подсматриваю', 'стыд'],
	index_pointing_at_the_viewer: ['ты', 'указываю'],
	heart_exclamation: ['сердце', 'восклицание'],
	smiling_face_with_heart_eyes: ['влюблен', 'любовь', 'сердечки'],
	ghost: ['призрак', 'бу'],
	sleeping_face: ['сплю', 'сон'],
	face_with_tears_of_joy: ['смех', 'слезы', 'хаха'],
	loudly_crying_face: ['плачу', 'слезы', 'грусть'],
	skull: ['череп', 'умер'],
	folded_hands: ['спасибо', 'молитва', 'пожалуйста'],
	dizzy_face: ['головокружение', 'шок'],
	clown_face: ['клоун'],
	grinning_face: ['улыбка'],
	grinning_face_with_big_eyes: ['улыбка', 'радость'],
	beaming_face_with_smiling_eyes: ['улыбка', 'довольный'],
	grinning_squinting_face: ['смех', 'улыбка'],
	slightly_smiling_face: ['улыбка'],
	winking_face: ['подмигиваю'],
	smiling_face_with_smiling_eyes: ['милый', 'улыбка'],
	smiling_face_with_hearts: ['любовь', 'влюблен'],
	face_blowing_a_kiss: ['поцелуй'],
	star_struck: ['вау', 'звезды'],
	winking_face_with_tongue: ['дразню'],
	zany_face: ['безумный', 'прикол'],
	shushing_face: ['тихо'],
	neutral_face: ['нейтрально'],
	expressionless_face: ['без эмоций'],
	face_without_mouth: ['без слов'],
	smirking_face: ['ухмылка'],
	unamused_face: ['недоволен'],
	face_with_rolling_eyes: ['закатил глаза'],
	grimacing_face: ['ой'],
	relieved_face: ['спокойно'],
	pensive_face: ['грусть', 'задумчивый'],
	sleepy_face: ['сонный'],
	drooling_face: ['слюни'],
	face_with_medical_mask: ['маска', 'болею'],
	face_with_thermometer: ['болею', 'температура'],
	nauseated_face: ['тошнит'],
	face_vomiting: ['рвота'],
	sneezing_face: ['чихаю'],
	hot_face: ['жарко'],
	cold_face: ['холодно'],
	exploding_head: ['взрыв мозга', 'шок'],
	cowboy_hat_face: ['ковбой'],
	partying_face: ['вечеринка'],
	smiling_face_with_sunglasses: ['круто', 'очки'],
	crying_face: ['плачу'],
	weary_face: ['устал'],
	tired_face: ['устал'],
	yawning_face: ['зевота'],
	face_with_steam_from_nose: ['злой', 'фырк'],
	cat_face: ['кот'],
	dog_face: ['собака'],
	monkey_face: ['обезьяна'],
	see_no_evil_monkey: ['не вижу'],
	hear_no_evil_monkey: ['не слышу'],
	speak_no_evil_monkey: ['не скажу'],
	pile_of_poo: ['кака'],
	alien: ['инопланетянин'],
	robot: ['робот'],
	jack_o_lantern: ['тыква', 'хэллоуин'],
	waving_hand: ['привет', 'пока'],
	ok_hand: ['ок'],
	victory_hand: ['мир', 'победа'],
	crossed_fingers: ['скрестил пальцы', 'удача'],
	call_me_hand: ['позвони'],
	middle_finger: ['фак'],
	raised_fist: ['кулак'],
	oncoming_fist: ['кулак'],
	clapping_hands: ['аплодисменты', 'браво'],
	raising_hands: ['ура'],
	handshake: ['рукопожатие'],
	writing_hand: ['пишу'],
	flexed_biceps: ['сила'],
	heart_with_arrow: ['любовь'],
	sparkling_heart: ['сердце'],
	growing_heart: ['сердце'],
	beating_heart: ['сердце'],
	revolving_hearts: ['сердечки'],
	orange_heart: ['оранжевое сердце'],
	yellow_heart: ['желтое сердце'],
	green_heart: ['зеленое сердце'],
	blue_heart: ['синее сердце'],
	purple_heart: ['фиолетовое сердце'],
	black_heart: ['черное сердце'],
	white_heart: ['белое сердце']
};
