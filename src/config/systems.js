import settings from './settings.js';
import { readContent, pickLocale } from '../content/load.js';

/* 구축 범위 · 사례 · 진행 순서. 문구는 content/systems.yml 에 있습니다. */
const tree = readContent('systems.yml');

export const systems = Object.fromEntries(
	settings.locales.map((lang) => [lang, pickLocale(tree, lang)])
);
