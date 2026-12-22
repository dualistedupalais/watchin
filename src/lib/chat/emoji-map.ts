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
	'fireworks',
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
	'cat_face',
	'pink_heart',
	'smiling_face_with_halo',
	'nerd_face',
	'angry_face',
	'face_with_peeking_eye',
	'cat_with_wry_smile',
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
import { GENERATED_UNICODE_TO_EMOJI_ID } from './emoji-unicode-generated';

const TEXT_PUNCTUATION_IDS = new Set(['exclamation_mark', 'question_mark']);
const TEXT_PUNCTUATION_KEYS = new Set(['!', '?']);

export const UNICODE_TO_EMOJI_ID: ReadonlyMap<string, string> = new Map<string, string>(
	Object.entries(GENERATED_UNICODE_TO_EMOJI_ID).filter(
		([key, id]) => !TEXT_PUNCTUATION_IDS.has(id) && !TEXT_PUNCTUATION_KEYS.has(key)
	)
);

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

export type MessagePart = { type: 'text'; value: string } | { type: 'emoji'; id: string };

export function splitMessageEmojis(
	text: string
): { parts: MessagePart[]; emojiCount: number } | null {
	const segments: string[] =
		typeof Intl !== 'undefined' && 'Segmenter' in Intl
			? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map(
					(s) => s.segment
				)
			: Array.from(text);
	const parts: MessagePart[] = [];
	let emojiCount = 0;
	let textBuf = '';
	for (const seg of segments) {
		const normalized = normalizeEmojiSegment(seg);
		const id = UNICODE_TO_EMOJI_ID.get(normalized);
		if (id) {
			if (textBuf) {
				parts.push({ type: 'text', value: textBuf });
				textBuf = '';
			}
			parts.push({ type: 'emoji', id });
			emojiCount += 1;
		} else {
			textBuf += seg;
		}
	}
	if (textBuf) parts.push({ type: 'text', value: textBuf });
	if (emojiCount === 0) return null;
	return { parts, emojiCount };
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
	fireworks: ['салют', 'фейерверк', 'праздник', 'ура'],
	confetti_ball: ['конфетти', 'праздник', 'шар'],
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
	cat_face: ['кот', 'кошка', 'котик', 'мордочка'],
	cat_with_wry_smile: ['кот', 'кошка', 'ухмылка', 'ухмыляется', 'хитрый кот'],
	grinning_cat: ['кот', 'кошка', 'улыбка'],
	grinning_cat_with_smiling_eyes: ['кот', 'кошка', 'улыбка'],
	smiling_cat_with_heart_eyes: ['кот', 'кошка', 'влюблен'],
	kissing_cat: ['кот', 'кошка', 'поцелуй'],
	crying_cat: ['кот', 'кошка', 'плачет'],
	pouting_cat: ['кот', 'кошка', 'злой'],
	weary_cat: ['кот', 'кошка', 'устал'],
	cat_with_tears_of_joy: ['кот', 'кошка', 'смех', 'слезы'],
	dog_face: ['собака', 'пес'],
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
