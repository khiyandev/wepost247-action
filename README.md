# WePost247 GitHub Action

Post, schedule or queue social media posts from a GitHub workflow with [WePost247](https://wepost247.com):
Instagram, Facebook, YouTube, LinkedIn, Threads, Pinterest, Bluesky, Mastodon, Telegram, Discord, Slack, WordPress and more.
Announce releases, share new blog posts or post a build's screenshot, with one step.

## Quick start

1. In WePost247, connect your accounts to a profile and create an API key (Settings → API keys).
2. In your repository: Settings → Secrets and variables → Actions → New repository secret `WEPOST247_API_KEY`.
3. Add a step:

```yaml
name: Announce release
on:
  release:
    types: [published]
jobs:
  announce:
    runs-on: ubuntu-latest
    steps:
      - uses: khiyandev/wepost247-action@v1
        with:
          api-key: ${{ secrets.WEPOST247_API_KEY }}
          profile: my-brand
          platforms: bluesky, linkedin, mastodon
          text: "${{ github.event.release.name }} is out: ${{ github.event.release.html_url }}"
```

## More examples

A picture from the repository, scheduled:

```yaml
      - uses: actions/checkout@v4
      - uses: khiyandev/wepost247-action@v1
        with:
          api-key: ${{ secrets.WEPOST247_API_KEY }}
          profile: my-brand
          platforms: instagram, threads
          text: New feature, see the changelog
          photos: docs/screenshot.png
          scheduled-date: 2027-01-05T09:00
          timezone: Europe/London
```

Next free queue slot, with per-platform options:

```yaml
      - uses: khiyandev/wepost247-action@v1
        id: post
        with:
          api-key: ${{ secrets.WEPOST247_API_KEY }}
          profile: my-brand
          platforms: youtube
          text: Release walkthrough
          video: https://example.com/walkthrough.mp4
          add-to-queue: true
          options: '{"youtube_privacy": "unlisted"}'
      - run: echo "Job ${{ steps.post.outputs.job-id }} is ${{ steps.post.outputs.status }}"
```

## Inputs

| Input | Required | Meaning |
|---|---|---|
| `api-key` | yes | WePost247 API key; keep it in a secret |
| `profile` | yes | Profile username whose connected accounts post |
| `platforms` | yes | Platforms, separated by commas or new lines |
| `text` | yes | The post text (the headline for YouTube and articles) |
| `description` | | Long text: YouTube description, article body |
| `photos` | | https URLs or files in the workspace, separated by commas or new lines |
| `video` | | One video: https URL or a file in the workspace |
| `document` | | One document (LinkedIn, Telegram): https URL or a file in the workspace |
| `scheduled-date` | | Post later, ISO 8601 (`2027-01-05T09:00`); local time in `timezone` unless it has an offset |
| `timezone` | | IANA time zone, e.g. `America/New_York` |
| `add-to-queue` | | `true` = the profile's next free queue slot |
| `first-comment` | | First comment (LinkedIn, Bluesky) |
| `options` | | Any per-platform option as JSON; list at [wepost247.com/docs/posting](https://wepost247.com/docs/posting) |
| `idempotency-key` | | Your own retry key. Default: one per step, run attempt and post content, so a retried step never posts twice |
| `base-url` | | Default `https://wepost247.com` |
| `fail-on-error` | | Default `true`: the step fails when a platform fails. Skipped platforms (not connected) are warnings |

Files must be inside the workspace (check out the repository first); paths outside it are refused.

## Outputs

| Output | Meaning |
|---|---|
| `request-id` | Request id, for the [status API](https://wepost247.com/docs/after-publishing) |
| `job-id` | Job id |
| `status` | `completed`, `partial`, `failed` or `scheduled` |
| `results` | Results per platform as JSON (`url`, `post_id`, `error`) |

Errors show the WePost247 error code, e.g. `plan_limit_uploads`; codes are listed at
[wepost247.com/docs/errors](https://wepost247.com/docs/errors).

## Links

- Documentation: https://wepost247.com/docs/
- SDKs, command line, n8n and MCP: https://github.com/khiyandev/wepost247-sdks
- Support: support@wepost247.com

MIT licence. WePost247 is a service of Khiyan Dev Private Limited.
