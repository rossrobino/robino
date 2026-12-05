---
"@robino/md": major
---

Load Shiki and `js-yaml` only when they are used.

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
