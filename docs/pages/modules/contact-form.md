---
title: Contact form
description: The contact-form module, its settings, its fields, and where its messages go.
order: 1
---

# Contact form

```html
<div data-module="contact-form"
     data-heading="Get in touch"
     data-subheading="We usually reply within two working days."
     data-inquiry-label="What would you like to ask about?"
     data-inquiry-options="General|Partnership|Press"></div>
```

| Attribute | Default | Use |
|---|---|---|
| `data-heading` | "Contact us" | The form's heading |
| `data-subheading` | "We typically respond within two business days." | The line under the heading |
| `data-inquiry-options` | none | Choices separated by `\|`; adds a drop-down above the message |
| `data-inquiry-label` | "What would you like to inquire about?" | The drop-down's label |

## Fields

First name, last name, email and message are required; phone is optional. With inquiry options, the chosen option is sent as the topic.

## Where messages go

- Every message is saved in your Cloudflare D1 database, in the `submissions` table.
- It's also emailed to the site's notification address, when the site has one; see [Publishing](/publishing). The address is never put on the page.
- Cloudflare Turnstile checks each message for spam, and a hidden field catches bots.

## Styling

The form uses `.site-form` classes (`.site-form-header`, `.site-form-row`, `.site-form-error`, `.site-form-success`), styled in the shared base stylesheet and restyled in your `styles.css`.
