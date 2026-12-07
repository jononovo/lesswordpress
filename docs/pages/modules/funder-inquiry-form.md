---
title: Funder inquiry form
description: The funder-inquiry-form module for organizations that take enquiries from funders and partners.
order: 2
---

# Funder inquiry form

An intake form for prospective funders and partners. It works like the [contact form](/modules/contact-form): messages are saved in D1 and, when set up, emailed.

```html
<div data-module="funder-inquiry-form"
     data-heading="Partner with us"
     data-subheading="Tell us about your organization and we'll be in touch."></div>
```

| Attribute | Default | Use |
|---|---|---|
| `data-heading` | "Funder inquiry" | The form's heading |
| `data-subheading` | "Share a few details and our team will reach out to discuss giving opportunities." | The line under the heading |

## Fields

| Field | Required |
|---|---|
| Organization | yes |
| Your name | yes |
| Email | yes |
| Role | no |
| Giving range: prefer not to say, under $25,000, $25,000 – $100,000, $100,000 – $500,000, $500,000+ | no |
| Areas of interest | no |
| Message | yes |
