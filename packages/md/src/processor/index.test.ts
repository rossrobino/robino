import { highlighter } from "../highlight/index.js";
import { Processor } from "./index.js";
import langHtml from "@shikijs/langs/html";
import langLua from "@shikijs/langs/lua";
import langMd from "@shikijs/langs/md";
import langTsx from "@shikijs/langs/tsx";
import { expect, test } from "vitest";
import { z } from "zod";

const processor = new Processor({
	highlighter: highlighter({
		langs: [langHtml, langMd, langTsx, langLua],
		langAlias: { ts: "tsx" },
	}),
});

const frontmatterSchema = z
	.object({
		title: z.string(),
		description: z.string(),
		keywords: z
			.string()
			.transform((val) => val.split(",").map((s) => s.trim().toLowerCase())),
		date: z.string(),
	})
	.strict();

const md = `---
title: Title
description: desc
keywords: 1, 2, 3
date: 10, 23, 23
---

<style>
	pre {
		padding: 1rem;
	}
</style>

# Heading 1

## Heading 2

| Header 1 | Header 2 |
|----------|----------|
| Cell 1   | Cell 2   |

Paragraph

\`\`\`ts {1}
console.log("hello");
console.log("hello"); // comment

const add = (a: number, b: number): number => {
	return a + b;
}
\`\`\`

\`\`\`html
<hello attr="hi">test</hello>
\`\`\`

\`\`\`lua
function hello_world()
  print("Hello, World!")
end
\`\`\`

hello

paragraph

test
`;

function chunk(md: string) {
	return md.split(/(?<=\n)/);
}

function fixed(md: string, size: number) {
	const chunks: string[] = [];

	for (let i = 0; i < md.length; i += size) {
		chunks.push(md.slice(i, i + size));
	}

	return chunks;
}

function random(md: string, seed: number) {
	const chunks: string[] = [];
	let value = seed;
	let i = 0;

	while (i < md.length) {
		value = (value * 1_664_525 + 1_013_904_223) >>> 0;

		const size = (value % 23) + 1;

		chunks.push(md.slice(i, i + size));
		i += size;
	}

	return chunks;
}

function defer() {
	let done!: () => void;

	return {
		promise: new Promise<void>((resolve) => {
			done = resolve;
		}),
		done,
	};
}

async function collectStream(stream: ReadableStream<string>) {
	const chunks: string[] = [];
	const reader = stream.getReader();

	while (true) {
		const { value, done } = await reader.read();

		if (done) break;
		if (value != null) chunks.push(value);
	}

	return chunks;
}

async function collectGenerate(gen: Iterable<string> | AsyncIterable<string>) {
	const chunks: string[] = [];

	for await (const value of processor.generate(gen)) {
		chunks.push(value);
	}

	return chunks;
}

async function read(chunks: string[]) {
	const stream = processor.stream(
		new ReadableStream({
			start(controller) {
				for (const value of chunks) controller.enqueue(value);
				controller.close();
			},
		}),
	);

	return (await collectStream(stream)).join("");
}

function pullWithin(reader: ReadableStreamDefaultReader<string>, ms = 100) {
	return new Promise<ReadableStreamReadResult<string>>((resolve, reject) => {
		const timer = setTimeout(() => {
			reject(new Error(`Timed out waiting for streamed HTML within ${ms}ms`));
		}, ms);

		reader.read().then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			(error) => {
				clearTimeout(timer);
				reject(error);
			},
		);
	});
}

async function make(chunks: string[]) {
	return (
		await collectGenerate(
			(function* () {
				for (const value of chunks) yield value;
			})(),
		)
	).join("");
}

function nextWithin(gen: AsyncIterator<string>, ms = 100) {
	return new Promise<IteratorResult<string>>((resolve, reject) => {
		const timer = setTimeout(() => {
			reject(new Error(`Timed out waiting for streamed HTML within ${ms}ms`));
		}, ms);

		gen.next().then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			(error) => {
				clearTimeout(timer);
				reject(error);
			},
		);
	});
}

test("render and stream produce same output", async () => {
	const html = processor.render(md);

	const stream = processor.stream(
		new ReadableStream({
			start(controller) {
				controller.enqueue(md);
				controller.close();
			},
		}),
	);
	let streamed = "";
	const reader = stream.getReader();
	while (true) {
		const { value, done } = await reader.read();
		if (value) streamed += value;
		if (done) break;
	}

	expect(streamed).toEqual(html);
});

test("render and stream produce same output with varied chunk boundaries", async () => {
	const html = processor.render(md);
	const cases = [
		chunk(md),
		fixed(md, 1),
		fixed(md, 2),
		fixed(md, 3),
		fixed(md, 5),
		fixed(md, 8),
		random(md, 1),
		random(md, 2),
		random(md, 3),
	];

	for (const value of cases) {
		expect(await read(value)).toEqual(html);
	}
});

test("render and generator produce same output", async () => {
	const html = processor.render(md);

	const gen = (async function* () {
		yield md;
	})();

	let streamed = "";

	for await (const chunk of processor.generate(gen)) {
		streamed += chunk;
	}

	expect(streamed).toEqual(html);
});

test("render and generator produce same output with varied chunk boundaries", async () => {
	const html = processor.render(md);
	const cases = [
		chunk(md),
		fixed(md, 1),
		fixed(md, 2),
		fixed(md, 3),
		fixed(md, 5),
		fixed(md, 8),
		random(md, 1),
		random(md, 2),
		random(md, 3),
	];

	for (const value of cases) {
		expect(await make(value)).toEqual(html);
	}
});

test("render and generator produce same output when one chunk contains multiple flushes", async () => {
	const value = "# Heading\n\nParagraph\n\n```ts\nconsole.log(1)\n```\n";
	const streamed = (
		await collectGenerate(
			(async function* () {
				yield value;
			})(),
		)
	).join("");

	expect(streamed).toEqual(processor.render(value));
});

test("generator flushes a completed paragraph before an unfinished fenced code block", async () => {
	const prefix = "# Title\n\nA full paragraph.\n\n";
	const start = "```js\nconsole.log(";
	const end = "1);\n```\n";
	const wait = defer();
	const gen = processor.generate(
		(async function* () {
			yield prefix + start;
			await wait.promise;
			yield end;
		})(),
	);
	const first = await nextWithin(gen);

	expect(first).toEqual({ value: processor.render(prefix), done: false });

	wait.done();

	let html = first.value ?? "";

	for await (const value of gen) {
		html += value;
	}

	expect(html).toEqual(processor.render(prefix + start + end));
});

test("stream flushes a completed paragraph before an unfinished fenced code block", async () => {
	const prefix = "# Title\n\nA full paragraph.\n\n";
	const start = "```js\nconsole.log(";
	const end = "1);\n```\n";
	const wait = defer();
	const stream = processor.stream(
		new ReadableStream({
			async start(controller) {
				controller.enqueue(prefix + start);
				await wait.promise;
				controller.enqueue(end);
				controller.close();
			},
		}),
	);
	const reader = stream.getReader();
	const first = await pullWithin(reader);

	expect(first).toEqual({ value: processor.render(prefix), done: false });

	wait.done();

	let html = first.value ?? "";

	// eslint-disable-next-line no-constant-condition
	while (true) {
		const { value, done } = await reader.read();

		if (done) break;
		if (value != null) html += value;
	}

	expect(html).toEqual(processor.render(prefix + start + end));
});

test("generator flushes a completed paragraph before a later unfinished fenced code block", async () => {
	const intro = "# Title\n\n";
	const block = "```ts\nconst a = 1;\n```\n";
	const prefix = "\nA paragraph after code.\n\n";
	const start = "```js\nconsole.log(";
	const end = "1);\n```\n";
	const wait = defer();
	const gen = processor.generate(
		(async function* () {
			yield intro + block;
			yield prefix + start;
			await wait.promise;
			yield end;
		})(),
	);
	const first = await nextWithin(gen);

	expect(first).toEqual({
		value: processor.render(intro + block),
		done: false,
	});

	const second = await nextWithin(gen);

	expect(second).toEqual({ value: processor.render(prefix), done: false });

	wait.done();

	let html = (first.value ?? "") + (second.value ?? "");

	for await (const value of gen) {
		html += value;
	}

	expect(html).toEqual(processor.render(intro + block + prefix + start + end));
});

test("generator flushes an ATX heading when the line ends", async () => {
	const heading = "## Hello\n";
	const wait = defer();
	const gen = processor.generate(
		(async function* () {
			yield heading;
			await wait.promise;
			yield "\nParagraph\n";
		})(),
	);
	const first = await nextWithin(gen);

	expect(first).toEqual({ value: processor.render(heading), done: false });

	wait.done();
});

test("stream flushes an ATX heading when the line ends", async () => {
	const heading = "## Hello\n";
	const wait = defer();
	const stream = processor.stream(
		new ReadableStream({
			async start(controller) {
				controller.enqueue(heading);
				await wait.promise;
				controller.enqueue("\nParagraph\n");
				controller.close();
			},
		}),
	);
	const reader = stream.getReader();
	const first = await pullWithin(reader);

	expect(first).toEqual({ value: processor.render(heading), done: false });

	wait.done();
});

test("render and stream handle inline triple backticks without treating them as a fence", async () => {
	const value = "Paragraph with ```inline``` backticks.\n\nNext paragraph.\n";

	expect(await read(chunk(value))).toEqual(processor.render(value));
});

test("render adds linked heading anchors", () => {
	expect(processor.render("# Heading 1")).toContain(
		'<h1 id="heading-1" tabindex="-1"><a class="header-anchor" href="#heading-1">Heading 1</a></h1>\n',
	);
});

test("render wraps tables in an overflow container", () => {
	const html = processor.render("| Header |\n| --- |\n| Cell |\n");

	expect(html).toContain('<div style="overflow-x: auto"><table>');
	expect(html).toContain("</table>\n</div>");
});

test("link detection requires a scheme unless fuzzy links are enabled", () => {
	const processor = new Processor();

	expect(processor.render("example.com https://example.com")).toBe(
		'<p>example.com <a href="https://example.com">https://example.com</a></p>\n',
	);

	processor.linkify.set({ fuzzyLink: true });

	expect(processor.render("example.com")).toBe(
		'<p><a href="http://example.com">example.com</a></p>\n',
	);
});

test("frontmatter uses YAML 1.2 core scalar types", async () => {
	expect(
		await processor.frontmatter(
			"date: 2026-10-13\nlabel: yes\nenabled: true\ncount: 012",
			z.object({
				date: z.string(),
				label: z.string(),
				enabled: z.boolean(),
				count: z.number(),
			}),
		),
	).toEqual({ date: "2026-10-13", label: "yes", enabled: true, count: 12 });
});

test("frontmatter keeps YAML merge keys as ordinary fields", async () => {
	expect(
		await processor.frontmatter(
			"defaults: &defaults\n  title: Shared\npost:\n  <<: *defaults",
			z.object({
				defaults: z.object({ title: z.string() }),
				post: z.object({ "<<": z.object({ title: z.string() }) }).strict(),
			}),
		),
	).toEqual({
		defaults: { title: "Shared" },
		post: { "<<": { title: "Shared" } },
	});
});

test.each(["", "\n", "# comment\n"])(
	"frontmatter rejects YAML without a document: %j",
	async (yaml) => {
		await expect(processor.frontmatter(yaml, z.undefined())).rejects.toThrow();
	},
);

test("process", async () => {
	const { source, article, headings, html, frontmatter } =
		await processor.process(md);

	expect(source).toBe(md);
	expect(article).toBeTypeOf("string");
	expect(article.at(0)).toBe("-");
	expect(headings).toBeInstanceOf(Array);
	expect(headings.at(0)?.id).toBeTypeOf("string");
	expect(headings.at(0)?.level).toBeTypeOf("number");
	expect(headings.at(0)?.name).toBeTypeOf("string");
	expect(html).toBeTypeOf("string");
	expect(frontmatter).toEqual({});
});

test("with frontmatter", async () => {
	const { source, frontmatter } = await processor.process(
		md,
		frontmatterSchema,
	);

	expect(source).toBe(md);
	expect(frontmatter.title).toBeTypeOf("string");
	expect(frontmatter.description).toBeTypeOf("string");
	expect(frontmatter.keywords).toBeInstanceOf(Array);
});

test("check Lua language support", async () => {
	const { html } = await processor.process(md);

	// Verify that the Lua code block was properly highlighted in the output HTML
	expect(html).toContain('<pre class="shiki');
	expect(html).toContain('<code class="language-lua">');
});

test("highlighter option rejects a plain options object", () => {
	expect(
		() =>
			// @ts-expect-error old `{ langs }` form
			new Processor({ highlighter: { langs: [langTsx] } }),
	).toThrow("@robino/md/highlight");
});
