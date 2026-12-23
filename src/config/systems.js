import settings from './settings.js';
import { readContent, pickLocale } from '../content/load.js';

/* 업무 전산 구축 문구는 content/systems.yml 에 있습니다. 첫 화면의 사례와 /systems 가 함께 씁니다. */
const tree = readContent('systems.yml');

export const systems = Object.fromEntries(
	settings.locales.map((lang) => [lang, pickLocale(tree, lang)])
);
