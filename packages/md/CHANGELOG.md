# @robino/md

## 8.0.0

### Major Changes

- c6c2a61: Load Shiki and `js-yaml` only when they are used.

  - Syntax highlighting moves to a separate `@robino/md/highlight` entry. The main `@robino/md` entry no longer imports Shiki, so processors without highlighting start faster and use less memory, and bundlers can leave Shiki out.
  - `js-yaml` is loaded the first time frontmatter is parsed.
  - Updates dependencies to their latest versions: Shiki 4.6.0, markdown-it 15.0.3, and js-yaml 5.5.0.
  - Adds an `exports` map with `.`, `./highlight` and `./package.json` entries. Imports of other paths inside the package, such as `@robino/md/dist/...`, are no longer supported.

  ### Migration

  Pass the result of `highlighter` from `@robino/md/highlight` to the `highlighter` option instead of a `{ langs, langAlias }` object. The options are the same, and so is the rendered HTML.

  ```diff
   import { Processor } from "@robino/md";
  +import { highlighter } from "@robino/md/highlight";
   import langJs from "@shikijs/langs/js";

   const processor = new Processor({
  -	highlighter: {
  -		langs: [langJs],
  -	},
  +	highlighter: highlighter({
  +		langs: [langJs],
  +	}),
   });
  ```

  The same change applies to the `highlighter` option of the `md` Vite plugin. Passing the old object throws an error that points to `@robino/md/highlight`.

## 7.1.0

### Minor Changes

- 3f087f0: Improve server-side Markdown streaming in `stream` and `generate`.

  - Emit top-level fenced code lines and table rows as they arrive in `stream` and `generate`. Syntax highlighting preserves multiline grammar state, language aliases, and highlighted line metadata. Chunks can contain open containers and must be written in order to one continuous HTML response; no client-side JavaScript is required.
  - Buffer unfinished input in pieces to avoid repeatedly copying and scanning growing paragraphs and code blocks. Emit headings, setext headings, and horizontal rules when their complete lines are available.
  - Fix premature boundaries in loose/nested lists, indented code, raw HTML, and comments. Handle tilde fences, split CRLF sequences, and lone carriage returns.
  - Preserve reference definitions and unresolved links by buffering the remaining input when later definitions can affect rendering. Custom plugins and parser/renderer modifications use a full render at the end to preserve document context. Irregular table rows also remain buffered to respect markdown-it's cell completion limit.

  ### Migration

  The method signatures remain `processor.stream(source)` and `processor.generate(source)`. Individual chunks can now contain open `<pre>`, `<code>`, and table containers. Write chunks in order to one continuous HTML response, or concatenate them before parsing the result. Consumers that parse each chunk as a standalone HTML fragment must update their handling. Concatenated HTML matches a full render of the same Markdown.

## 7.0.0

### Major Changes

- 44e7c86: Update dependencies to their latest stable releases, including Shiki 4.5, Markdown-it 15, JS-YAML 5, and the Prettier plugins.

  `@robino/md` now uses the TypeScript declarations bundled with Markdown-it and JS-YAML. Custom Markdown-it plugins must use the public exports (`MarkdownIt`, `MarkdownItOptions`, and `RendererRule`) instead of the old DefinitelyTyped declarations or internal subpath imports.

  Frontmatter uses the YAML 1.2 core schema: dates remain strings, merge keys (`<<`) are not expanded, empty or comment-only input throws, and complex mapping keys are rejected. Update frontmatter and validation schemas accordingly.

  Automatic links require a URL scheme by default. Call `processor.linkify.set({ fuzzyLink: true })` to restore bare-domain detection.

## 6.1.0

### Minor Changes

- d50d0ab: Add `?frontmatter` transform to the `md` Vite plugin that validates and exports only Markdown frontmatter, allowing eager metadata imports without pulling lazy Markdown content into the entry chunk. The query requires a configured `FrontmatterSchema`.

## 6.0.2

### Patch Changes

- 4970e4d: Export the complete, unmodified Markdown `source` from processor and Vite results.

## 6.0.1

### Patch Changes

- 4854cf2: Require TypeScript 7 and enable additional strict compiler checks.

## 6.0.0

### Major Changes

- 1c356d4: Rename `Processor#getHeadings()` to `Processor#headings()` and `Processor#getFrontmatter()` to `Processor#frontmatter()`.
- affc388: Upgrade the package from Shiki `3.x` to `4.x`.
- 9adf766: Stop exporting the internal `anchor` and `tableOverflow` plugins from the package root.

## 5.0.1

### Patch Changes

- 26fac15: Improve incremental markdown streaming so completed content can flush before an unfinished fenced code block, and flush heading lines earlier while streaming.
- 0777166: Replace the `markdown-it-anchor` dependency with a simplified built-in heading anchor plugin while preserving linked heading output.

## 4.0.0

### Major Changes

- b6dfbf7: Rename `renderStream` to `stream`

### Minor Changes

- b6dfbf7: feat: Add `generate` function

### Patch Changes

- 9b7887a: update dependencies

## 3.2.1

### Patch Changes

- 8f9748a: fix: update plugin name
- 2a0d92e: fix: make `Result` type arg optional

## 3.2.0

### Minor Changes

- e7e5819: feat: add vite plugin

## 3.1.2

### Patch Changes

- 15b90e8: update dependencies

## 3.1.1

### Patch Changes

- ffc1dc3: add jsdoc comments

## 3.1.0

### Minor Changes

- c23ed31: feat: add `renderStream` method to easily render/highlight and stream the output from an LLM on the server

  ```ts
  import { OpenAI } from "openai";

  const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

  const stream = await openai.chat.completions.create({
  	messages: [
  		{
  			role: "user",
  			content: "write some sample prose, a list, js code, table, etc.",
  		},
  	],
  	model: "gpt-4o-mini",
  	stream: true,
  });

  const mdStream = new ReadableStream<string>({
  	async start(c) {
  		for await (const chunk of stream) {
  			const content = chunk.choices[0]?.delta.content;
  			if (content) c.enqueue(content);
  		}
  		c.close();
  	},
  });

  const htmlStream = processor.renderStream(mdStream);
  ```

  The result will come in chunks of elements instead of by word since the entire element needs to be present to render and highlight correctly.

### Patch Changes

- debe3c4: qol: extend markdown to expose all of it's methods on the `Processor`

## 3.0.0

### Major Changes

- 0613189: Breaking changes
  - Renamed
    - `MarkdownProcessor` => `Processor`
    - type `MdHeading` => `Heading`
    - type `MdData` => `Result`
    - type `MarkdownProcessorOptions` => `Options`
  - Adds `<div style="overflow-x: auto;">` around each table element to prevent overflow
  - Skips highlighting if there are no `highlighter.langs` provided

  Patch changes
  - improve `getHeadings` performance

### Patch Changes

- 66dd9b6: add git links to package.json
- 0613189: update dependencies

## 2.0.0

### Major Changes

- d32d250: feat: update to use [Standard Schema](https://github.com/standard-schema/standard-schema) instead of Zod

  This enables a variety of validation libraries to be used in addition to Zod.

  BREAKING - this also requires the `process` method to now be async.

## 1.0.4

### Patch Changes

- 97a19fd: update dependencies

## 1.0.3

### Patch Changes

- f2e4111: update to shiki v2

## 1.0.2

### Patch Changes

- f8cf9e7: update dependencies
- f8cf9e7: fix: make MarkdownProcessor `options` optional

## 1.0.1

### Patch Changes

- 5477333: make zod a peer dependency since only types are used in the package, user supplies the frontmatterSchema

## 1.0.0

### Major Changes

- e28349e: v1.0.0
  - This package follows semantic versioning, so it will no longer have breaking changes on minor releases.

## 0.2.2

### Patch Changes

- 17d1a1e: update dependencies

## 0.2.1

### Patch Changes

- cf7594b: remove some langs - replace with aliases

## 0.2.0

### Minor Changes

- 47aada0: make `processMarkdown` sync

## 0.1.3

### Patch Changes

- a3ae427: remove top level await

## 0.1.2

### Patch Changes

- 5c2e681: create fine-grained bundle so it doesn't load all langs/themes

## 0.1.1

### Patch Changes

- 7aabe69: Remove site specific error message

## 0.1.0

### Minor Changes

- 5cd9507: Splits `robino` into a monorepo with separate packages.
