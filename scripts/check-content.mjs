/**
 * content/ 의 문구를 검사합니다.
 *
 * 한쪽 언어가 비었거나 꼭 있어야 할 항목이 없으면, 배포되기 전에 여기서 멈춥니다.
 * 지금까지는 영어를 빠뜨려도 조용히 배포되고 나중에 화면에서 발견했습니다.
 *
 * npm run build 가 자동으로 실행합니다.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { readContent } from '../src/content/load.js';
import settings from '../src/config/settings.js';

const LOCALES = settings.locales;
const problems = [];

/**
 * 일부러 비워 둘 수 있는 자리입니다. content/ 의 해당 항목 위에도 같은 내용이
 * 주석으로 적혀 있으니, 여기를 고치면 그 주석도 함께 고쳐 주세요.
 *
 * 그 밖의 자리는 값이 없으면 실수로 봅니다 — 빈 값이 그대로 배포되면 화면에
 * 열쇠말(site.descriptionTail 같은 글자)이나 빈 줄이 나갑니다.
 */
const OPTIONAL = new Set([
	'ui:site.descriptionTail', // 사이트 설명 끝에 덧붙이는 한 문장
	'services:subName', // 제품명 아래 작은 이름
	'services:pageName', // 상세 페이지의 큰 제목(비우면 제품명)
	'services:pageSubName', // 상세 페이지 큰 제목 아래 작은 이름(비우면 subName)
	'services:metaTitle', // 검색 결과에 보일 제목 전체(비우면 「제품명 — 소개 | ISO Service」)
	'services:summaryDetail', // 카드의 부연 한 줄
	'services:releaseNote', // 릴리스 목록 위의 안내 한 줄
]);

/** OPTIONAL 에서 쓰는 앞자리. 서비스 파일은 이름이 달라도 한 묶음으로 봅니다. */
function scopeOf(file) {
	return file.startsWith('services/') ? 'services' : file.replace(/\.yml$/, '');
}

function report(file, where, message) {
	problems.push({ file, where, message });
}

/** { ko, en } 묶음을 만나면 두 언어가 다 찼는지 봅니다. */
function walk(node, file, path) {
	if (Array.isArray(node)) {
		node.forEach((item, i) => walk(item, file, `${path}[${i}]`));
		return;
	}
	if (node === null || typeof node !== 'object') return;

	const present = LOCALES.filter((lang) => lang in node);
	if (present.length > 0) {
		if (OPTIONAL.has(`${scopeOf(file)}:${path}`)) return;
		for (const lang of LOCALES) {
			if (!(lang in node)) {
				report(file, path, `${lang} 이 없습니다 (${present.join('·')} 만 있습니다)`);
				continue;
			}
			const value = node[lang];
			const isEmpty =
				value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
			if (isEmpty) report(file, path, `${lang} 이 비어 있습니다`);
		}
		return;
	}
	for (const [key, child] of Object.entries(node)) {
		walk(child, file, path ? `${path}.${key}` : key);
	}
}

/** 서비스마다 반드시 있어야 하는 항목 */
const SERVICE_REQUIRED = [
	'name',
	'tagline',
	'metaTagline',
	'summary',
	'description',
	'features',
	'requirements',
	'faq',
];

const SITE_REQUIRED = ['brand', 'url', 'contactEmail'];

// ── 사이트 값
const site = readContent('site.yml');
for (const key of SITE_REQUIRED) {
	if (!site[key] || String(site[key]).trim() === '') report('site.yml', key, '값이 없습니다');
}
if (site.url && site.url.endsWith('/')) report('site.yml', 'url', '끝에 슬래시를 빼 주세요');

// ── 화면 공통 문구
walk(readContent('ui.yml'), 'ui.yml', '');

// ── 공유 카드
walk(readContent('og.yml'), 'og.yml', '');
walk(readContent('systems.yml'), 'systems.yml', '');
walk(readContent('demo.yml'), 'demo.yml', '');
walk(readContent('legal/privacy-bible-onair.yml'), 'legal/privacy-bible-onair.yml', '');

// ── 서비스
const { services } = await import('../src/config/services.js');
for (const service of services) {
	const file = `services/${service.slug}.yml`;
	const tree = readContent(file);
	walk(tree, file, '');
	for (const key of SERVICE_REQUIRED) {
		if (!(key in tree)) report(file, key, '항목이 없습니다');
	}
	// 화면에 그림이 있으면 설명도 같은 수만큼 있어야 합니다.
	const shots = service.screenshots?.length ?? 0;
	for (const lang of LOCALES) {
		const captions = service[lang]?.screenshotCaptions?.length ?? 0;
		if (shots !== captions) {
			report(file, 'screenshotCaptions', `그림은 ${shots}장인데 설명은 ${captions}개입니다 (${lang})`);
		}
	}
	// 자주 묻는 질문의 그림 — 주소(ko·en)와 대체 글은 위 walk 가 봅니다. 여기서는 파일과 크기를 봅니다.
	(tree.faq ?? []).forEach((item, i) => {
		(item.images ?? []).forEach((image, j) => {
			const where = `faq[${i}].images[${j}]`;
			if (!image.src) report(file, `${where}.src`, '그림 주소가 없습니다');
			if (!image.alt) report(file, `${where}.alt`, '대체 글이 없습니다');
			for (const key of ['width', 'height']) {
				if (!Number.isInteger(image[key]) || image[key] <= 0) {
					report(file, `${where}.${key}`, '그림 크기(픽셀, 정수)를 적어 주세요');
				}
			}
			for (const lang of LOCALES) {
				const src = image.src?.[lang];
				if (typeof src !== 'string' || !src.startsWith('/')) continue;
				if (!existsSync(resolve('public', `.${src}`))) {
					report(file, `${where}.src.${lang}`, `public${src} 파일이 없습니다`);
				}
			}
		});
	});
}

if (problems.length === 0) {
	console.log('content 검사 통과');
} else {
	const byFile = new Map();
	for (const p of problems) {
		if (!byFile.has(p.file)) byFile.set(p.file, []);
		byFile.get(p.file).push(p);
	}
	console.error('');
	for (const [file, list] of byFile) {
		console.error(`✗ content/${file}`);
		for (const p of list) console.error(`  ${p.where || '(뿌리)'} — ${p.message}`);
	}
	console.error('\n배포되지 않았습니다. 위 내용을 채우고 다시 실행하세요.\n');
	process.exit(1);
}
