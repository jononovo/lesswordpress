---
title: Sections
description: Write a block once and place it on any page, template, header or footer.
order: 2
---

# Sections

A section is a block you write once and place anywhere: a list of courses, a strip of partner logos, a newsletter box.

1. Write it in `sections/<name>.html`.
2. Place it on any page, page template, header or footer:

   ```html
   <div data-section="courses"></div>
   ```

Edit the section file and every place it appears changes.

- A section can't place another section.
- If the name doesn't match a file, a warning box shows where the section should be.
- Links in a section work like links in a page.
- Sections can hold modules.
