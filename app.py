from flask import Flask, render_template, request, jsonify
import requests
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlparse
import time

app = Flask(__name__)

# Global stack to store URLs
url_stack = []
visited_urls = set()
scraped_data = []


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/stack', methods=['GET'])
def get_stack():
    """Return current stack state"""
    return jsonify({
        'stack': url_stack,
        'stack_size': len(url_stack),
        'visited_count': len(visited_urls),
        'scraped_data': scraped_data
    })


@app.route('/api/push', methods=['POST'])
def push_url():
    """Push a URL onto the stack"""
    data = request.json
    url = data.get('url', '').strip()

    if not url:
        return jsonify({'error': 'URL is required'}), 400

    # Add http:// if no protocol specified
    if not url.startswith(('http://', 'https://')):
        url = 'https://' + url

    url_stack.append(url)

    return jsonify({
        'success': True,
        'message': f'Pushed: {url}',
        'stack': url_stack,
        'stack_size': len(url_stack)
    })


@app.route('/api/pop', methods=['POST'])
def pop_url():
    """Pop a URL from the stack"""
    if not url_stack:
        return jsonify({'error': 'Stack is empty'}), 400

    popped_url = url_stack.pop()

    return jsonify({
        'success': True,
        'popped_url': popped_url,
        'message': f'Popped: {popped_url}',
        'stack': url_stack,
        'stack_size': len(url_stack)
    })


@app.route('/api/scrape', methods=['POST'])
def scrape_and_push():
    """Scrape the top URL and push discovered links"""
    if not url_stack:
        return jsonify({'error': 'Stack is empty. Add a URL first.'}), 400

    current_url = url_stack[-1]  # Peek at top

    if current_url in visited_urls:
        return jsonify({
            'success': False,
            'message': f'URL already visited: {current_url}'
        })

    try:
        # Fetch the page
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        response = requests.get(current_url, headers=headers, timeout=10)
        response.raise_for_status()

        # Parse HTML
        soup = BeautifulSoup(response.content, 'html.parser')

        # Find all links
        links = []
        for link in soup.find_all('a', href=True):
            absolute_url = urljoin(current_url, link['href'])

            # Only include http/https links from same domain
            parsed_current = urlparse(current_url)
            parsed_link = urlparse(absolute_url)

            if (parsed_link.scheme in ['http', 'https'] and
                    parsed_link.netloc == parsed_current.netloc and
                    absolute_url not in visited_urls and
                    absolute_url not in url_stack):
                links.append(absolute_url)

        # Mark as visited
        visited_urls.add(current_url)

        # Pop current URL
        url_stack.pop()

        # Push new links onto stack (limit to first 10 to avoid overwhelming)
        new_links = links[:10]
        url_stack.extend(new_links)

        # Store scrape result
        scrape_result = {
            'url': current_url,
            'links_found': len(links),
            'links_added': len(new_links),
            'title': soup.title.string if soup.title else 'No title',
            'timestamp': time.strftime('%H:%M:%S')
        }
        scraped_data.append(scrape_result)

        # Keep only last 20 scrape results
        if len(scraped_data) > 20:
            scraped_data.pop(0)

        return jsonify({
            'success': True,
            'message': f'Scraped {current_url}',
            'links_found': len(links),
            'links_added': len(new_links),
            'new_links': new_links,
            'stack': url_stack,
            'stack_size': len(url_stack),
            'scrape_result': scrape_result
        })

    except requests.exceptions.RequestException as e:
        visited_urls.add(current_url)
        url_stack.pop()

        return jsonify({
            'success': False,
            'error': str(e),
            'message': f'Failed to scrape {current_url}: {str(e)}'
        })


@app.route('/api/clear', methods=['POST'])
def clear_stack():
    """Clear the entire stack and reset"""
    global url_stack, visited_urls, scraped_data
    url_stack = []
    visited_urls = set()
    scraped_data = []

    return jsonify({
        'success': True,
        'message': 'Stack cleared'
    })


if __name__ == '__main__':
    app.run(debug=True, port=5000)