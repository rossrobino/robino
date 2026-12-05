import type { Highlighter } from "../processor/index.js";
import {
	type GrammarState,
	type HighlighterCoreOptions,
	createCssVariablesTheme,
	createHighlighterCoreSync,
	hastToHtml,
} from "@shikijs/core";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import langMd from "@shikijs/langs/md";
import { fromHighlighter } from "@shikijs/markdown-it";
import { transformerMetaHighlight } from "@shikijs/transformers";

export type { Highlighter };

/** Shiki highlighter options. */
export interface HighlighterOptions {
	/** Custom shiki grammars to load */
	langs: NonNullable<HighlighterCoreOptions<true>["langs"]>;

	/**
	 * Define custom aliases used
	 *
	 * @default undefined
	 */
	langAlias?: HighlighterCoreOptions<true>["langAlias"];
}

/**
 * Creates a [Shiki](https://shiki.style/) syntax highlighter to pass to the
 * `Processor`'s `highlighter` option. Code is styled with the
 * [CSS variables](https://shiki.style/guide/theme-colors#css-variables-theme) theme.
 *
 * Shiki is only loaded by importing this entry, so processors without
 * highlighting do not pay its startup cost.
 *
 * @param options highlighter options
 * @returns highlighter for the `Processor`
 */
export const highlighter = (options: HighlighterOptions): Highlighter => {
	const shiki = createHighlighterCoreSync({
		themes: [createCssVariablesTheme()],
		langs: [langMd, ...options.langs],
		engine: createJavaScriptRegexEngine(),
		...(options.langAlias == null ? {} : { langAlias: options.langAlias }),
	});
	const langs = new Set(shiki.getLoadedLanguages());
	const highlight = transformerMetaHighlight();

	return {
		plugin: fromHighlighter(shiki, {
			theme: "css-variables",
			transformers: [highlight],
			defaultLanguage: "md",
			fallbackLanguage: "md",
		}),

		line({ code, lang, meta, number, state }) {
			if (!langs.has(lang)) lang = "md";

			const hast = shiki.codeToHast(code, {
				lang,
				theme: "css-variables",
				...(state ? { grammarState: state as GrammarState } : {}),
				meta: { __raw: meta },
				transformers: [
					{
						line(node) {
							return highlight.line?.call(this, node, number);
						},
					},
				],
			});

			const pre = hast.children[0];
			if (pre?.type !== "element") {
				throw new Error("Expected a Shiki pre element");
			}
			const element = pre.children[0];
			if (element?.type !== "element") {
				throw new Error("Expected a Shiki code element");
			}

			return {
				html: hastToHtml(element.children),
				state: shiki.getLastGrammarState(hast),
			};
		},
	};
};
