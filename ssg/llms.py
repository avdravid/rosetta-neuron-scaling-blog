"""Generate llms.txt from live post data."""

from ssg.config import SITE_URL, SITE_DESCRIPTION, SITE_TITLE


def generate_llms_txt(posts, sequence_metadata, output_dir):
    """Generate llms.txt listing all public content."""

    lines = [
        f'# {SITE_TITLE}',
        '',
        f'> {SITE_DESCRIPTION}',
        '',
        '## Posts',
        '',
    ]

    for post in sorted(posts, key=lambda p: p.get('date', ''), reverse=True):
        if post.get('hidden') or post.get('slug') == 'about':
            continue
        title = post.get('title', '')
        url_path = post.get('url_path', post['slug'])
        desc = post.get('description', '')
        entry = f'- [{title}]({SITE_URL}/{url_path})'
        if desc:
            entry += f': {desc}'
        lines.append(entry)

    lines.append('')

    (output_dir / 'llms.txt').write_text('\n'.join(lines))
    print('✓ Generated llms.txt')
