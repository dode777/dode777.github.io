/**
 * 공유 카드가 읽을 문구 파일(scripts/og-content.js)을 만듭니다.
 *
 * 글자는 content/og.yml 에, 홈 카드 속 예시 전산의 자료는 content/demo.yml 에
 * 있습니다. 여기서 둘을 합쳐 한 벌로 만들어 두면, 문구를 한 곳에서만 고쳐도
 * 카드가 따라옵니다.
 *
 * npm run build 가 자동으로 실행합니다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { readContent, pickLocale } from '../src/content/load.js';
import settings from '../src/config/settings.js';
import { initialState } from '../src/lib/demo.js';

const og = readContent('og.yml');
const LOCALES = settings.locales;


const content = {};
for (const lang of LOCALES) {
	const demo = pickLocale(readContent('demo.yml'), lang);
	const state = initialState(demo);
	const name = (list, id) => list.find((entry) => entry.id === id).name;
	const money = (row) =>
		demo.money.replace(
			'{n}',
			(demo.items.find((item) => item.id === row.item).price * row.qty).toLocaleString('en-US')
		);

	content[lang] = {
		eyebrow: og.eyebrow,
		home: {
			headline: pickLocale(og.home.headline, lang),
			foot: pickLocale(og.home.foot, lang),
			sub: pickLocale(og.home.sub, lang),
			// 그림 속 예시 전산. 첫 화면과 같은 자료(content/demo.yml)를 씁니다.
			demo: {
				company: `${demo.company} ${demo.system}`,
				menu: Object.values(demo.menu),
				rows: state.rows.map((row) => ({
					client: name(state.clients, row.client),
					item: name(demo.items, row.item),
					qty: row.qty,
					amount: money(row),
				})),
			},
		},
		services: Object.fromEntries(
			Object.entries(og.services).map(([slug, card]) => [
				slug,
				{
					headline: pickLocale(card.headline, lang),
					pillName: pickLocale(card.pillName, lang),
					pillTagline: pickLocale(card.pillTagline, lang),
					foot: pickLocale(card.foot, lang),
				},
			])
		),
	};
}

const banner = `/* 자동 생성 파일입니다. 고치지 마세요.
   문구는 content/og.yml 과 content/demo.yml 에 있고,
   npm run build 가 이 파일을 다시 만듭니다. */\n`;

writeFileSync('scripts/og-content.js', `${banner}window.OG = ${JSON.stringify(content, null, '\t')};\n`, 'utf8');
console.log('scripts/og-content.js 생성');

/*
 * 카드 원본을 브라우저로 직접 열 때도 글꼴이 나오도록, 글꼴 주소만 상대 경로로
 * 바꾼 사본을 만들어 둡니다. 원본(pretendard.css)은 사이트가 씁니다.
 */
const FONT_DIR = 'public/assets/fonts/pretendard';
const fontCss = readFileSync(`${FONT_DIR}/pretendard.css`, 'utf8');
writeFileSync(
	`${FONT_DIR}/pretendard.relative.css`,
	`/* 자동 생성 파일입니다. 고치지 마세요.\n   pretendard.css 와 같은 내용이되 글꼴 주소만 상대 경로입니다.\n   scripts/og-*.html 을 브라우저로 직접 열 때 쓰입니다. */\n` +
		fontCss.replaceAll("url('/assets/fonts/pretendard/", "url('./"),
	'utf8'
);
console.log('public/assets/fonts/pretendard/pretendard.relative.css 생성');
