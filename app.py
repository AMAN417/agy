import time
from datetime import datetime
import urllib.request
from flask import Flask, jsonify, render_template, request
import feedparser
from bs4 import BeautifulSoup

app = Flask(__name__)

# In-memory cache for parsed release notes
CACHE_DURATION_SEC = 300  # 5 minutes
cache = {
    "data": None,
    "last_fetched": 0
}

def parse_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    
    # Using urllib with User-Agent to avoid potential blocking
    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    req = urllib.request.Request(url, headers=headers)
    
    with urllib.request.urlopen(req, timeout=10) as response:
        xml_content = response.read()
        
    feed = feedparser.parse(xml_content)
    parsed_updates = []
    
    for entry in feed.entries:
        date_str = entry.get('title', 'Unknown Date')
        entry_id = entry.get('id', '')
        entry_link = entry.get('link', '')
        
        # Parse publication date
        updated_raw = entry.get('updated') or entry.get('published')
        updated_formatted = ""
        if updated_raw:
            try:
                # Isoformat date parsing
                dt = datetime.fromisoformat(updated_raw)
                updated_formatted = dt.strftime('%B %d, %Y')
            except Exception:
                updated_formatted = date_str
        else:
            updated_formatted = date_str
            
        contents = entry.get('content')
        if not contents:
            summary_html = entry.get('summary', '')
            if summary_html:
                parsed_updates.append({
                    'id': f"{entry_id}-0",
                    'date': updated_formatted,
                    'raw_date': updated_raw,
                    'type': 'Update',
                    'html': summary_html,
                    'text': BeautifulSoup(summary_html, 'html.parser').get_text().strip(),
                    'link': entry_link
                })
            continue
            
        content_html = contents[0].get('value', '')
        soup = BeautifulSoup(content_html, 'html.parser')
        
        h3s = soup.find_all('h3')
        if not h3s:
            parsed_updates.append({
                'id': f"{entry_id}-0",
                'date': updated_formatted,
                'raw_date': updated_raw,
                'type': 'Update',
                'html': content_html,
                'text': soup.get_text().strip(),
                'link': entry_link
            })
            continue
            
        current_type = "Update"
        current_siblings = []
        update_index = 0
        
        for element in soup.contents:
            if hasattr(element, 'name') and element.name == 'h3':
                # Save previous update if it had content
                if current_siblings:
                    sub_soup = BeautifulSoup('', 'html.parser')
                    for sib in current_siblings:
                        sub_soup.append(sib)
                    html_str = str(sub_soup)
                    text_str = sub_soup.get_text().strip()
                    
                    if text_str or html_str:
                        parsed_updates.append({
                            'id': f"{entry_id}-{update_index}",
                            'date': updated_formatted,
                            'raw_date': updated_raw,
                            'type': current_type,
                            'html': html_str,
                            'text': text_str,
                            'link': entry_link
                        })
                        update_index += 1
                
                current_type = element.get_text().strip()
                current_siblings = []
            else:
                current_siblings.append(element)
                
        # Append the last update
        if current_siblings:
            sub_soup = BeautifulSoup('', 'html.parser')
            for sib in current_siblings:
                sub_soup.append(sib)
            html_str = str(sub_soup)
            text_str = sub_soup.get_text().strip()
            
            if text_str or html_str:
                parsed_updates.append({
                    'id': f"{entry_id}-{update_index}",
                    'date': updated_formatted,
                    'raw_date': updated_raw,
                    'type': current_type,
                    'html': html_str,
                    'text': text_str,
                    'link': entry_link
                })
                
    # Sort updates by date descending (should match feed, but double-safe)
    # We parse the iso format or keep feed order. Feed order is already newest first.
    return parsed_updates

def get_cached_notes(force=False):
    now = time.time()
    if force or cache["data"] is None or (now - cache["last_fetched"]) > CACHE_DURATION_SEC:
        cache["data"] = parse_release_notes()
        cache["last_fetched"] = now
    return cache["data"], cache["last_fetched"]

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        data, last_fetched = get_cached_notes(force=force_refresh)
        return jsonify({
            'success': True,
            'updates': data,
            'last_fetched': last_fetched,
            'count': len(data)
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/stats')
def get_stats():
    try:
        data, last_fetched = get_cached_notes()
        # Count types
        type_counts = {}
        for item in data:
            t = item['type']
            type_counts[t] = type_counts.get(t, 0) + 1
            
        return jsonify({
            'success': True,
            'total_updates': len(data),
            'categories': type_counts,
            'last_fetched': last_fetched
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    print("Starting BigQuery Release Notes dashboard on http://localhost:5000")
    app.run(host='127.0.0.1', port=5000, debug=True)
