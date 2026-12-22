+++
title = "What Comes in an AI Hacker's Toolbox?"
author = ["Piotr Polak"]
date = 2026-12-17
lastmod = 2026-12-22
categories = ["AI security", "Product security"]
description = "I read the configuration files and instructions in about twenty AI hacking frameworks. One describes how to attack devices over Bluetooth but doesn't install the tools to do it."
+++

Over a couple of weeks I cloned about twenty framework repositories, not counting forks, and read what they bundle, install and invoke. Not the README. Not the launch post. The Dockerfiles, the tool configs, the skills directories, at the snapshot I pinned. Several ship their docs and skill packs in Chinese  so part of the reading went through an agent translating as I went.

## The common toolkit {#common-toolkit}

Strip away the branding and the frameworks carry much the same equipment. The chart shows the tools that the most frameworks install or declare (the [full table](#toolkit-table), with a short description of each tool, is in the appendix):

{{< figure src="/images/ai_toolkit_common_tools.png" link="/images/ai_toolkit_common_tools.png" alt="The most common tools in AI pentest frameworks: nmap appears in 17 of the frameworks reviewed, sqlmap in 13, nuclei, nikto and hydra in 12 each, katana and ffuf in 11 each, subfinder and gobuster in 10 each, and httpx in 9." >}}

None of this is new. Every tool on that list is older than the frameworks that use it. The AI frameworks did not invent a new way to attack; they put an agent in charge of the workflow your pentest team already runs.

The agent decides which tool to run next and reads the result. Several of them also write their own scripts as they go: in a lab attack run by researcher Renzon Cruz, ARTEX wrote 722 scripts and payloads in one night.

## Where they differ

**How much they carry.** CyberStrikeAI defines ninety tools, from recon to reverse engineering. It reads like a full Kali install translated into YAML by someone who was told the customer wants everything. METATRON allows six.

**What the agent can reach.** ARTEX's main image is well stocked, but its sandbox is now on by default, and commands there run in a smaller image: nmap, ffuf, curl, netcat, DNS utilities, plus python3, git, an SSH client and tmux. That is enough to write and run scripts, clone a repository or keep a session open - and far short of the main image's arsenal.

**Who does the work.** ARTEX runs its own agent code. Cairn hands each task to an existing coding agent: Claude Code, Codex or Pi. Those are programs, not models: Cairn's example configuration runs DeepSeek through Claude Code.

**Whether it can hold a session.** Tools like Metasploit's console expect someone to stay at the prompt, which one-off commands cannot do. Decepticon keeps a terminal session open so the agent can type, read the reply and carry on. It is also the only one that ships command-and-control servers, the open-source Havoc and Sliver, which let an attacker keep control of machines after breaking in.

The [full list](#tools-per-framework) for ten of the frameworks is at the end of this post.

## The frameworks sort themselves

Read the repositories and four distinct types emerge. They borrow from each other, so the borders between them are soft rather than strict.

### Orchestrator platforms

Cairn, ARTEX, PentAGI, CyberStrikeAI and LOOP all bet on the same idea: one part breaks down your goal, other agents do the work, and results land somewhere shared. Most run those agents in parallel; PentAGI works through its subtasks one at a time.

- Cairn came first: an open-source experiment in goal-directed search, with a shared blackboard and role-less workers. It solved all 54 problems in Tencent's 2nd AI Penetration Testing Challenge - the only team to do so - and still finished third overall.
- Cairn itself has since been used in real intrusions: Unit 42 documented one cluster running 25 operations against 19 organizations with a customized fork of it. ARTEX took the same design into operational use, and separate reports from Unit 42 and Microsoft document it being abused in the wild.
- The Cairn author has since built two successors, Cairn_Y and CyberRadix (the latter withheld until defensive tools mature), and argues that the shared-graph design cannot deliver coverage-complete testing: a graph built to find one path to the goal will always skip the branches that full-site testing would have to verify.
- ARTEX keeps a second graph just for assets, which tracks what has been tested.

The others differentiated on packaging: PentAGI lowered the entry barrier, CyberStrikeAI wrapped the same idea in a governed web workspace with a dashboard and an audit trail, LOOP bet on isolation - every worker in a gVisor sandbox, Kubernetes-native.

### Scanner products with an agent inside

Strix: CLI-first, Docker-sandboxed, built for a developer's pipeline. It can ask for approval before risky actions, but that is off by default (`STRIX_ACTION_APPROVALS`).

### Tool bridges

HexStrike AI is an MCP bridge with about 90 tool endpoints: an external AI client can drive through it whatever is installed on the host. The README advertises "12+ autonomous AI agents", but I found no calls to a language model in the server code. The intelligence comes from the client.

### White-box analyzers

Shannon: give it the source code and a running copy of the app, and it looks for weaknesses in the code, then proves them against the live app. A different input model from the network-side frameworks.

## What the sample does not cover

The gaps told me more than the overlaps. No framework I checked installs a WiFi, Bluetooth or industrial-protocol tool by name. Cairn's Kali image inherits aircrack-ng, but an inherited package is not a supported capability. OSINT platforms are thin to absent. For industrial devices, what ships is indirect. The nuclei-templates library can identify Siemens, Allen-Bradley, Schneider Modicon and Modbus devices. Metasploit, which redamon and PentestAgent's Kali image install, goes further: it has dozens of industrial modules, including one that writes to a PLC over Modbus.

The exception on the agent side is Decepticon, and it is a big one. It defines specialist agents for industrial control systems, IoT devices, wireless and phishing, and they are enabled by default. The industrial agent covers Modbus, DNP3, S7comm, BACnet and OPC-UA. The IoT and wireless agents cover BLE, Zigbee, WiFi and sub-GHz radio. What is missing is the equipment: the container images do not install the protocol tools these agents are told to use, and radio work needs hardware attached. The industrial agent is told to confirm authorization before touching a device, but I found no code that enforces it. I have not tested any of it.

Phishing is less of a gap than I expected. Besides Decepticon's agent, redamon has a step-by-step workflow for building a payload and sending it by email, and CyberStrikeAI has a playbook: a Chinese skill file, instructions only, like its wireless one.

## Does the model matter?

Not to this list. The same nmap and nuclei run whether the brain is Opus, DeepSeek or an abliterated Qwen. The one documented real-world cluster with model-level detail agrees: it ran one fork of Cairn across 25 operations, mostly on GLM 5.2 with DeepSeek V4 on the rest, escalating to the stronger DeepSeek tier when a target resisted, and neither model refused the attackers' self-written authorization statement. The repositories show what a model can call, not what it will choose or how well. That depends on the model, the harness, the budget and the target, which is the subject of the next post.

## What this means for connected products

My day job is security for connected devices, so I went looking for that world in these repositories and found it mostly in one of them, as instructions without tools. The others are web and network specialists, apart from the industrial modules that come with Metasploit.

Connected devices can be attacked in two ways. The first is over their local wireless interfaces, such as WiFi, Bluetooth or Zigbee, which requires the attacker to be physically present, within radio range. The second is remotely over IP: the device's own web interface when it is exposed to the internet, its cloud API, its update server, a management backend or the vendor's support portal. Current frameworks focus on the second.

The first is lacking: Decepticon has instructions for it, and CyberStrikeAI ships a wireless-hardware-attack playbook, but neither installs the tools or the radio hardware. Physical presence and access to the local wireless interface are not always necessary, though: a device taken over remotely can become the radio that reaches its neighbours.

The fridge waves - the October and November 2026 attacks that pushed supermarket refrigeration controllers in France, then at least a dozen other European countries, into defrost cycles - were remote intrusions, not someone standing next to a refrigerator with a laptop. The Swiss NCSC cited weak passwords in the October attacks in France. It described a known login bypass as a possible way in. The missing wireless tooling is a limitation on the frameworks, not a protection for the devices. The way in is very often IP, and the attacker does not always need to speak the domain-specific protocol to control the device: a compromised mobile app, the cloud backend, or a device acting as a gateway between the IoT network and IP can do that speaking.

Therefore, absence from a tool list is not absence of capability, nor is it protection. State actors already have the skill, the resources and the motive to touch industrial controllers and connected devices; they do not need a framework to do it. Those refrigerator waves - grocery cold chains across multiple countries, blood-bank cold-room setpoints pushed far above their required range - showed that the disruptive-motive class exists and operates. Romania's cybersecurity director called the skill level semi-amateurish. No AI framework was needed. The Danfoss controllers ran web servers exposed to the internet.

So do not conclude that your devices are safe because the frameworks do not speak their protocols. The tools for those protocols are already public - the frameworks that install Metasploit already carry its industrial modules - and the one framework that ships ICS instructions, Decepticon, enforces nothing when it uses them: the rule about confirming authorization lives only in the agent's instructions, with no code behind it. If the model ignores that instruction, the framework still acts.

The test for anyone shipping connected devices is whether one compromised management account can both change a setpoint and silence the alarm. Manufacturers should fix these weaknesses now - management interfaces left exposed to the internet, credentials that are guessed or defaulted, alarms that can be silenced from the same compromised account - before an attacker combines the two things this post has already shown exist: public tools that speak industrial protocols, and devices whose management interfaces are open to them.

They should also think twice about what functionality is exposed to management systems over IP. Every remote setpoint, every firmware-update endpoint, every diagnostic interface is an attack surface that does not require proximity, does not require a protocol plugin, and is already reachable by the tools in this inventory.

Design the invariants now: access control without default passwords, default-deny egress, signed firmware, secure updates, per-device identity, monitoring that does not share an entry point with the attack. That last control is not hypothetical: the blood banks lost nothing because their monitoring was independent of the compromised supplier platform.

Nothing here is surprising. Techniques known for years are now being automated with agents. The controls we have known for years still apply, but they need to be applied correctly, whether the attack is driven by a human or an agent.

## Appendix {#appendix}

### The common toolkit {#toolkit-table}

| Tool | What it does | Frameworks |
|---|---|---|
| nmap | port and service scanner: finds what is listening on a host and what software is behind it | 17 |
| sqlmap | automates SQL injection against web-facing databases | 13 |
| nuclei | fires a template library of known vulnerabilities at web targets | 12 each |
| nikto | scans web servers for risky defaults, outdated software and misconfigurations | 12 each |
| hydra | brute-forces logins with credential lists: SSH, web forms, databases | 12 each |
| katana | crawls a website, mapping its links and endpoints for the other tools to attack | 11 each |
| ffuf | fuzzes web servers for hidden directories, files and parameters using wordlists | 11 each |
| subfinder | discovers a domain's subdomains from passive public sources | 10 each |
| gobuster | brute-forces hidden directories and virtual hosts with wordlists | 10 each |
| httpx | confirms which discovered hosts actually serve web pages, and collects their headers and titles | 9 |

### Tools per framework {#tools-per-framework}

What each one installs or declares, not what its README claims. Selected examples; pinned commits are in the [references](#references).

| Framework | Verified tools (bundled or driven) |
|---|---|
| ARTEX (BaaRai, 64b5e5d), main image | nmap, nuclei, httpx, subfinder, katana, ffuf, dalfox, sqlmap, wafw00f, hashcat, hydra, john, ncrack, impacket, paramiko, scapy, arp-scan/arping/fping/netdiscover, dnsutils, whois, bbot, Playwright + Chromium; jadx (mcp-rea image); traffic capture (compose service). Default sandbox worker: nmap, ffuf, curl, netcat, dnsutils, git, openssh-client, python3, tmux, jq; Android adb tooling |
| CyberStrikeAI (smile178998 mirror, 8d23091d) | 90 tool configs: nmap, masscan, rustscan, subfinder, amass, katana, gobuster, ffuf, dirsearch, nuclei, nikto, dalfox, sqlmap, wpscan, hydra, hashcat, john, impacket, metasploit, bloodhound, netexec, linpeas, ghidra, radare2, pacu, prowler, scout-suite, trivy, checkov, kube-bench, kube-hunter, virustotal/shodan/fofa/quake search, and more |
| HexStrike AI | MCP bridge with 90 tool endpoints (the README says 150+ tools): nuclei, httpx, subfinder, katana, nmap, nikto, wpscan, wafw00f, enum4linux, dnsenum, metasploit, trivy, and more |
| Strix (826bd575) | nmap, nuclei, httpx, subfinder, katana, ffuf, sqlmap, naabu, wafw00f, arjun, dirsearch, trivy, gitleaks, trufflehog, netcat, whois, dnsutils, Caido proxy |
| LOOP | nmap, subfinder, httpx, katana, nuclei - plus MCP for anything else |
| Cairn (8e7e0ea) | Kali-based worker container: nuclei, katana, dalfox, cloudfox, kerbrute, naabu, nikto, netexec, gitleaks, pwntools, Playwright + kali-linux-headless. Workers: Claude Code/Codex/Pi |
| Decepticon | Recon set in the sandbox (nmap, masscan, naabu, subfinder, httpx, katana, nuclei, gobuster, sqlmap, nikto, whatweb, whois, dig, hydra, impacket, responder, searchsploit) + Havoc and Sliver C2 sidecars |
| redamon | nmap, masscan, naabu, amass, subfinder, httpx, katana, ffuf, nuclei, nikto, dalfox, sqlmap, whatweb, wpscan, dig, hydra, searchsploit, dnsx, metasploit, netexec |
| METATRON | nmap, nikto, whatweb, whois, dig, curl |
| PentestAgent | Kali image: nmap, nikto, gobuster, sqlmap, wpscan, hydra, john, hashcat, metasploit, nuclei, ffuf, ZAP, Burp Suite. The default image has only nmap, tcpdump, netcat and dnsutils |

## References {#references}

Repositories [1-16](#ref-1) are the clones read for this post (the full set, including lines later grouped as forks). [17-19](#ref-17) are the research the claims rest on. [20-25](#ref-20) are the sources for the refrigerator incidents. [26-27](#ref-26) document ARTEX's abuse in the wild.

1. {{< ref-anchor 1 >}}[ARTEX (BaaRai)](https://github.com/BaaRai/ARTEX) - tool inventory at 64b5e5d; [ARTEX (RuoJi6)](https://github.com/RuoJi6/ARTEX) - c556195
2. {{< ref-anchor 2 >}}[Cairn](https://github.com/oritera/Cairn) - 8e7e0ea
3. {{< ref-anchor 3 >}}[Strix](https://github.com/usestrix/strix) - 826bd575
4. {{< ref-anchor 4 >}}[LOOP](https://github.com/R3DRUN3/loop) - e3fe25f
5. {{< ref-anchor 5 >}}[HexStrike AI](https://github.com/0x4m4/hexstrike-ai) - d689933
6. {{< ref-anchor 6 >}}[Shannon](https://github.com/KeygraphHQ/shannon) - ccd96a2
7. {{< ref-anchor 7 >}}[CyberStrikeAI](https://github.com/smile178998/CyberStrikeAI) (mirror at 8d23091d; [upstream](https://github.com/AIPentest/CyberStrikeAI) taken down 2026-11-26)
8. {{< ref-anchor 8 >}}[PentAGI](https://github.com/vxcontrol/pentagi) - cffed94
9. {{< ref-anchor 9 >}}[Decepticon](https://github.com/BitterSecurity/Decepticon) - f5321cc (specialist agents in packages/decepticon/decepticon/agents/standard/)
10. {{< ref-anchor 10 >}}[redamon](https://github.com/samugit83/redamon) - a947657
11. {{< ref-anchor 11 >}}[Pentest-Swarm-AI](https://github.com/Armur-Ai/Pentest-Swarm-AI)
12. {{< ref-anchor 12 >}}[METATRON](https://github.com/sooryathejas/METATRON) - 9dd2ee3
13. {{< ref-anchor 13 >}}[PentestAgent](https://github.com/GH05TCREW/PentestAgent) - 5bcf872
14. {{< ref-anchor 14 >}}[pentest-copilot](https://github.com/bugbasesecurity/pentest-copilot)
15. {{< ref-anchor 15 >}}[airecon](https://github.com/pikpikcu/airecon)
16. {{< ref-anchor 16 >}}[nuclei-templates ICS detection set](https://github.com/projectdiscovery/nuclei-templates) (network/detection/ics/)
17. {{< ref-anchor 17 >}}[Unit 42 - "Attackers Use Autonomous AI to Target Semiconductor, Defense and Civil Society Sectors"](https://unit42.paloaltonetworks.com/cairn-framework-ai-autonomous-attacks/)
18. {{< ref-anchor 18 >}}[le1xia0 - "From Cairn to ARTEX: I Built the Paradigm - Now Here's How We Stop It"](https://le1xia0.substack.com/p/from-cairn-to-artex-i-built-the-paradigmnow)
19. {{< ref-anchor 19 >}}[Renzon Cruz - "Inside Mizan Chain: The Fintech I Built for ARTEX to Attack (Part 1)"](https://www.agenticir.si/research/artex-vs-mizan-chain)
20. {{< ref-anchor 20 >}}[Wikipedia - "2026 European refrigerator hacks"](https://en.wikipedia.org/wiki/2026_European_refrigerator_hacks)
21. {{< ref-anchor 21 >}}[Reuters (via Medscape) - "French Blood Banks Hit Alongside Cyberattack on European Supermarkets"](https://www.medscape.com/s/viewarticle/french-blood-banks-hit-alongside-cyberattack-european-2026a1001649)
22. {{< ref-anchor 22 >}}[Euronews - "Hot freezers, lost GPS and fake bombs: Europe's month of cyberattacks"](https://www.euronews.com/2026/11/22/hot-freezers-lost-gps-and-fake-bombs-europes-month-of-cyberattacks)
23. {{< ref-anchor 23 >}}[Fortune - "Hackers overheated freezers at 700 French supermarkets. America's cold chain has the same weak spots"](https://fortune.com/2026/12/05/freezer-hacks-europe-danfoss-us-cold-chain-risk/)
24. {{< ref-anchor 24 >}}[Swiss NCSC (BACS) - "Report on cyberattacks against refrigeration systems"](https://www.bacs.admin.ch/en/26-kuehlsysteme-en)
25. {{< ref-anchor 25 >}}[Euronews (Simon Ormiston) - "Italy holds emergency talks as supermarket fridge attacks spread across Europe"](https://www.euronews.com/2026/11/03/italy-holds-emergency-talks-as-supermarket-fridge-attacks-spread-across-europe) (2026-11-03; carries the DNSC chief's "semi-amateurish" quote)
26. {{< ref-anchor 26 >}}[Microsoft Threat Intelligence - "What defenders need to know about ARTEX, the agentic AI framework threat actors abuse"](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/) (2026-11-25)
27. {{< ref-anchor 27 >}}[Unit 42 - "ARTEX and AI-Powered Red Teaming Tools: What Defenders Need to Know"](https://unit42.paloaltonetworks.com/artex-and-ai-powered-red-teaming-tools/)
