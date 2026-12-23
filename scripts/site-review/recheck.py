"""Recheck ambiguous HTTP responses with anonymous navigation headers. No JavaScript or login."""
from crawl import get, site, local, save, out, ua, asset
import json
import re
import requests
import time
from bs4 import BeautifulSoup
import xml.etree.ElementTree as ET

l=json.loads((out/"external.json").read_text())
local.client=requests.Session()
local.client.trust_env=False
local.client.headers.update({"User-Agent":ua,"DNT":"1","Accept-Language":"en-US,en;q=0.9","Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"})
results={}
for url,res in l.items():
    if res["status"]==200 and "captcha" not in res["title"].lower() and "smile178998" not in url:continue
    try:
        r=get(url)
        title=BeautifulSoup(r.content[:20000],"html.parser").find("title")
        results[url]=[r.status_code,title.get_text(strip=True)[:110] if title else ""]
    except Exception as e:
        results[url]=[type(e).__name__]
    print(url,results[url],flush=True)
    time.sleep(.5)
save("recheck",results)
results={}
for path in ["/categories/index.xml","/post/what_drives_an_ai_agent_framework/","/404.html","/robots.txt","/site.webmanifest","/sitemap.xml","/index.xml","/post/index.xml","/categories/ai-security/index.xml"]:
    r=get(site+path)
    data={"status":r.status_code}
    if path.endswith(".xml") and r.ok:
        root=ET.fromstring(r.content)
        data["items"]=len(root.findall("channel/item"))
        data["draft"]="what_drives_an_ai_agent_framework" in r.text
        data["media"]=re.findall(r'src="([^"]+)"', " ".join(x.text or "" for x in root.findall('channel/item/description')))
    if path=="/site.webmanifest":data["colors"]=[r.json()["theme_color"],r.json()["background_color"]]
    if path=="/robots.txt":data["robots"]=r.text[:250]
    results[path]=data
save("extra-http",results)
