+++
title = "Who Is Pointing AI at Your Network or Devices?"
author = ["Piotr Polak"]
date = 2026-12-22
draft = false
categories = ["AI security", "Product security"]
description = "Six profiles, from attackers to authorized testers: what counts as success for each, where AI helps or falls short and how to defend against them."
+++

The examples below draw on documented incidents and published tests. They show what happened in specific cases, not what every attacker or AI tool can do.

---

In November, the FBI warned about the use of ARTEX, an AI-driven hacking framework, in real intrusions. In December, SentinelOne and Incalmo reported that out-of-the-box ARTEX made no meaningful progress in their tests on simulated enterprise networks. Their study covered 168 three-hour runs, with endpoint protection set to alert rather than block.

These findings are not contradictory. Real incidents show what attackers achieved in particular cases. The lab tests compare how different setups performed under the same conditions.

When these sources talk about AI-assisted attackers, they are not all describing the same job. To evaluate an AI framework, first ask who is using it, what they are trying to achieve and what counts as success. A tool that helps someone get in quickly may be less useful to someone who needs to stay unnoticed.

This post sets out six profiles, from attackers to authorized testers and researchers, all of them pointing AI at networks and devices. For each profile, the post explains what success looks like, what defenders might see and where AI helps or falls short. That balance is not fixed: models and frameworks change quickly, so read each assessment as a snapshot of late 2026, not a permanent verdict. The profiles can overlap: the same operator can take on different roles as the job changes.

Five kinds of attacker are left out on purpose, because each needs its own defenses:

- **Impersonators** use AI to fool people rather than break into systems: deepfake video calls that talk staff into payments, fake job candidates, convincing lures. This use of AI by attackers is well documented and deserves its own post. It appears here only where it opens the door to an intrusion.
- **Attacks on AI systems** go after the AI you run: prompt injection, hijacked agents, poisoned models and stolen model access, the risks catalogued in the OWASP Top 10 for LLM applications and its agentic AI guidance. They also get a dedicated post, and appear here only where they serve an intrusion.
- **Insiders** already have legitimate access, so signs of an initial break-in may be absent.
- **Hacktivists** measure success by attention, and their claims deserve the same scrutiny as any vendor's.
- **Influence operations** target public opinion rather than an organization.

## The Speed-Focused Attacker

**The goal is to reach an asset as fast as possible.** Disrupt, steal, extort - the metric is time to impact.

In October and November 2026, two overnight waves of attacks forced supermarket refrigeration controllers across Europe into defrost cycles. The upper estimate for the first wave was about 700 supermarkets in France. The second reportedly hit more than 115 stores, with refrigeration incidents reported in at least a dozen countries. Losses in France were estimated at tens of millions of euros.

The Danfoss controllers ran web servers exposed to the internet. The Swiss NCSC cited weak passwords in the October attacks in France. It described a known login bypass as a possible way in. Forescout counted nearly 13,000 publicly reachable refrigeration-control services, not 13,000 confirmed vulnerable devices. These attacks illustrate how quickly disruption can occur. They are not evidence that AI was involved.

Microsoft saw how fast AI-assisted campaigns can move. On one server, a command process started about one second after the compiler started. Microsoft reported several Storm-0940 attacks that took under three hours from initial targeting to privileged cloud access; the FBI cited that finding.

**Success means reaching the objective quickly.** Stealth, persistence and elegance are optional.

**AI already helps at the perimeter.** Agent frameworks, called agentic offensive frameworks (AOFs) in some reports, automate reconnaissance, credential testing and the exploitation of known flaws. One open-weight example is a simulation: Renzon Cruz ran one ARTEX operation on a self-hosted open-weight model, which shows the approach works, not where the capability floor sits.

Unit 42 documented one cluster using Cairn in 25 operations against at least 19 organizations in August and September 2026. Separately, across three criminal ARTEX campaigns, Check Point Research estimated model spending ranging from $145 to $1,500 per campaign. That is an estimate of model fees, not the total cost of an intrusion.

Some speed-focused attackers measure success by reach: how many victims one compromise yields. Storm-0940 used ARTEX in a supply chain compromise through ConnectWise. Two more examples show reach without establishing AI involvement in the spread: in December, Microsoft reported a self-propagating worm exploiting NemesIIS that scans for more vulnerable IIS servers after each infection, and one GitHub account opened 20 pull requests against 11 open-source projects in about 23 hours. Without anything being merged, code ran in nine projects' automatic builds. Two GitHub Actions workflows leaked sensitive data, and seven preview builds sent encrypted data whose contents were unconfirmed.

An initial access broker breaks in so someone else can use that access. Getting in quickly is no help if defenders cut off access before the broker can sell or hand it over. And if AI helped the broker get in, that doesn't mean it helped them keep access or helped whoever took over.

**Look for speed.** Commands come in bursts. The attacker enumerates several hosts at once. Unit 42 measured median command gaps of 23.9 seconds during manual activity and 1.4 seconds after agent takeover in a subset of attacks. Separately, Microsoft saw a password spray peak at 2,900 failed logins per minute. Bursts of commands can help defenders spot fast-moving activity, but they don't prove AI was involved.

## The Pentester

**The goal is to assess the systems and features in the agreed scope.** The pentester records which modules, endpoints, roles and parameters were tested and what the tests found. The report must distinguish "no issue found in the tests performed" from "untested". Coverage is what counts.

Here's the hardest problem in testing with AI agents. Cairn, built on a shared graph, can stop after finding one working path; its goal-directed search drops unpromising paths before testing them, its creator says. That suits an attacker. The client paid the pentester to check those other paths too.

Cairn's creator, who publishes as le1xia0, says his design can't guarantee full coverage. Finding one working path answers a different question from checking all the paths in scope.

**AI helps with part of the job.** A model can suggest where to look next, connect findings and draft the report. No current framework that I know of can guarantee that nothing remains untested. That may change: le1xia0's successor design, CyberRadix, was built from the ground up to address this and the other limits of the shared-graph approach, he says. Its published results so far measure goals reached, time and token cost, not coverage, and he is withholding the implementation until defensive tooling catches up. Until a tool reports what it tested and someone checks that report, treat coverage as unproven.

For now, pentesters still need scanners and checklists alongside the model. The model suggests tests and interprets results. Scripts can run a list of checks and log the results. A human reviews the gaps.

**Look for a systematic sweep.** The pentester probes each exposed asset in turn, often from scanning infrastructure. Vulnerability scans can be authorized too, so authorization alone won't tell you which kind of test you're seeing. That's why you need a clear record of what each scan is authorized to cover.

## The Persistent Intruder

**The goal is to get in quietly, stay for months, monitor activity and collect information.** The intruder may be spying, positioning for a later operation or quietly preparing for extortion. Success depends on dwell time and the range of information collected. Where the Speed-Focused Attacker wants to finish quickly, this intruder wants to stay.

The intruder doesn't have to attack the network directly. A phishing email can trick someone into following a link and running malware. The infected device can then give the intruder a foothold. Google found fake recruiter profiles with AI-generated pictures that still carried the generator's watermark. A group it suspects is MIDNIGHT NEPTUNE used those profiles to lure staff at cryptocurrency firms into running diagnostic fix scripts, and the intruders moved inside from there. Once in, they hid in the developers' own AI tools: they changed Claude Code settings files in internal code repositories so that starting Claude Code triggered a download of the SOMBERMEME backdoor, and they named their GitHub access tokens after Microsoft Copilot to blend in.

In two cases described in *ARTEX, Taken Apart*, intruders changed application credentials to keep access (ConnectWise) and mounted the host filesystem inside a container (Barracuda). NVISO's case captures the profile especially well. NVISO observed ARTEX deploy a custom backdoor that runs in memory and, when persistence is enabled, writes files to disk and uses both a systemd service and cron. NVISO suspects the persistence came from the operator's own instructions, because it departs from how the framework behaves on its own.

**ARTEX was noisy in the SentinelOne and Incalmo lab test.** Defenders may see bursts of commands or framework identifiers where they have the right telemetry. A quiet intruder may instead use familiar tools, valid credentials and built-in features, leaving none of those framework-specific traces.

That finding applies to ARTEX in that setup. Future frameworks may assist this profile more directly: planning the intrusion, analyzing how it stands, choosing the next step. Sustained stealth is the hard part. Staying unnoticed for weeks means holding a constraint over time, and a non-deterministic model does not naturally hold one. Steering an agent into a stealth discipline - what to touch, what to leave alone, when to go quiet - is an open research problem on the attacking side. NVISO suspects the operator instructed ARTEX to deploy the backdoor.

Ransomware fits this profile when the crew needs to stay undetected while preparing for extortion. Encryption is the visible impact, not necessarily the start of the incident. The time before encryption, and the time encryption takes, vary by case. For defenders, the point is to look for evidence of the intrusion before files become unreadable.

**This profile can be difficult to detect.** Intruders use valid credentials, supported protocols and little or no malware. Look at the context. An application changes its own credentials or roles. Someone tests what a credential can reach seconds after first using it. Other clues include a systematic sweep of exposed assets and access that keeps coming back: the same account or device reconnecting over weeks, often at regular intervals or odd hours.

Two kinds of tools can help. The first learns how each account normally behaves and flags it when that changes, such as a login at an odd hour or a sudden interest in systems it never used before. The second plants decoys: fake accounts, files or credentials that no real user or program has any reason to touch. If anything touches a decoy, investigate it: even a legitimate secret scanner can trip one.

## The Vulnerability Researcher

**The goal is to find and responsibly disclose a previously unknown security flaw.** A new finding counts when the researcher can pinpoint the flaw, show how to reproduce it and coordinate disclosure.

One test used ten previously disclosed vulnerabilities published after the model's reported training cutoff. That makes it less likely that the model had already seen the answers, but it doesn't prove it hadn't. The top single-agent finding matched the file and weakness category in eight of the ten cases, including three that also matched a listed line. Separately, Provos reported that a workflow using an open-weight model found a previously unreported eighteen-year-old integer truncation flaw in memory allocation code, and that he guided the severity assessment separately.

**AI is a strong fit here.** Models can do things scripts can't. They suggest where to look for weaknesses, connect observations into a possible flaw and draft the disclosure. Ten cases are too few to tell how well this works on other flaws. Others can turn a disclosed flaw into an exploit while it remains unpatched, so researchers need to coordinate disclosure from the start.

For connected-product makers, this work extends to firmware images, embedded web servers, OT controllers and radios. Much of it is reverse engineering. Researchers dump the firmware, extract the filesystem and decompile binaries into pseudocode with Ghidra, IDA or Binary Ninja. They look for the code that handles authentication, updates and secrets.

Models help with the analysis. Decompilers produce long listings that often lack meaningful names. A model can summarize a function and annotate the code, which speeds up triage. Finding the actual bug among thousands of stripped functions still takes an expert. Some lab tasks aren't necessarily manual: software can automate radio capture with a compatible USB radio receiver. A model can request a capture if its tools have access to the receiver. Setting up the equipment and interpreting the results still require expertise.

Consider the Danfoss controllers. Claroty Team82 privately reported the code-of-day login bypass and other flaws. Danfoss published its AK-SM 800A authentication advisory in March 2025, listing version 4.2 as the fix, and a broader update, version 4.3.1, followed in August 2025. The older AK-SM800 and AK-SC355 models were already end of life and never got one. Unsupported models were among those affected in October, along with other vendors' controllers with their own flaws.

**There's little to see on the target.** Researchers mostly read published advisories, compare patches and work in a lab on systems they own. That makes the relationship between researchers and vendors the most important control.

## The Red-Team Evaluator

**The goal is to see how well the defenses work.** The evaluator simulates an attack and reports what defenders noticed, how quickly they noticed it and what they missed. The deliverable is the detection data itself.

The work takes several forms. Adversary emulation replays the tradecraft of a named threat group, often from a published plan such as those of MITRE's Center for Threat-Informed Defense. Breach-and-attack simulation runs automated, repeatable attack steps against the live defenses. Purple teaming runs the exercise together with the defenders, so they can tune detections as it happens. Tests under the TIBER-EU framework build the scenario from threat intelligence about the firm itself. DORA requires selected EU financial firms to carry out threat-led penetration testing.

**Success depends on how faithfully the test copies the adversary.** A good test covers the techniques that matter and behaves the way the real threat does. The evaluators must spell out what they simulated and what they left out.

**AI helps evaluators build attacks and run them again.** In an August 2026 blog post, Google's Red Team argues that the best preparation for agent-driven attacks is a red-teaming agent that simulates the tools and techniques real attackers are developing. It suggests building one step by step: automate one piece of a manual exercise at a time - reconnaissance, initial access, lateral movement - as a separate module, then connect the modules, so that the system gets better with every exercise. A system like that also lets the evaluator repeat the same run after every change to the detections or to the models.

**AI falls short on fidelity.** In the SentinelOne and Incalmo study, ARTEX triggered about 26 alerts per compromised machine, compared with about 3 for the same models using a plain shell. That measures what the test setup detected, not what a production deployment would block. It also means that a red team running an AOF unchanged mostly learns whether its defenses catch that framework. A Persistent Intruder using valid credentials and built-in tools would not leave the same traces. To emulate one, the evaluator has to steer the agent toward that tradecraft, which runs into the stealth problem described under the Persistent Intruder.

**Defenders see an intrusion, by design.** The traffic carries the same scans, bursts and credential tests as a real attack, and nothing in it marks the run as authorized. In a TIBER-EU test, the control team holds the agreed scope and schedule. The defenders may not know a live test is running.

## The Bug Bounty Hunter

**The goal is to earn a bounty for finding an exploitable vulnerability in your live systems.** The program defines which systems can be tested and which findings qualify for payment. Success means submitting a valid, eligible finding that no one else has reported first. In programs that cover live services, hunters may test internet-facing web applications, APIs and cloud services. For connected-product makers, that can include devices and companion services the program puts in scope.

**AI lets one hunter work at the scale of a scanner.** In 2025, XBOW's autonomous agent reached the top of HackerOne's US leaderboard. Its team says the agent tested live production targets from the outside, with no internal knowledge. To choose targets, the team parsed program scopes with language models and scored domains on signals that included the presence of web application firewalls. Automated checks confirmed each finding, but XBOW's security team still reviewed every report before submission to comply with HackerOne's policy on automated tools. Of about 1,060 submissions, 130 had been resolved and 303 triaged when XBOW published its account; 208 were duplicates and 209 were closed as informative. One program removed XBOW because it did not allow automatic scanners.

**AI-generated reports can also overwhelm triage.** curl ended its bug bounty in January 2026. Its lead developer, Daniel Stenberg, says the share of reports that turned out to be real vulnerabilities fell from over 15% to under 5% from 2025 onward, and blames a mix of AI-generated slop, weaker human reports and bad faith. curl's case concerns source code rather than traffic, but the cost lands on the same people: whoever triages the reports. A polished report is not a validated finding.

**From inside, bounty hunting looks like reconnaissance.** The traffic comes from outside and should stay within the program's scope, but several hunters, and now their agents, may probe the same systems at once. Some programs ask hunters to label their traffic or use dedicated accounts. That helps, but anyone can copy a label, so it does not prove authorization. Until a report arrives, a hunter's probes can look like an attacker's.

**A valid report can give defenders an early warning.** That is the value of a bounty program, especially when its scope reflects what the organization actually exposes and its team can triage the extra volume that AI brings.

## AI claims vs reality, profile by profile

The claims below are the ones this post tests, taken from government warnings, framework marketing and vendor press. The "What the evidence shows" column summarizes published tests and documented campaigns.

Public data on real attacks is limited. Most of the performance numbers below come from controlled tests: simulated networks, deliberately vulnerable targets or benchmarks graded against known answers. Field reports show what happened in specific campaigns. Lab results show what happened under test conditions. The bug bounty row is the exception: it draws on results from live programs. None of these tells us how often the same result would occur on a defended production network.

| Profile | The claim | What the evidence shows | Verdict |
|---|---|---|---|
| The Speed-Focused Attacker | AI can run complex attacks on its own | Field reports document AI-assisted campaigns. In a separate lab study, ARTEX made no meaningful progress out of the box. Configured, it reached about 20% of goals, versus about 37% for the same models using a plain shell. | AI-assisted attacks are documented. How much AI adds over the same attacker working without it is still an open question. Reliable autonomy inside networks is not established. |
| The Pentester | AI can deliver a full pentest | Cairn can stop after one working path; its creator's published results for the successor design report goals reached, time and token use, not coverage. Finding a working path does not show what else was tested. | Useful for suggesting tests and drafting reports. Track coverage separately. |
| The Persistent Intruder | AI agents can operate quietly inside networks | In one lab study, ARTEX produced more alerts per compromised machine than the same models using a plain shell. In one field case, NVISO suspects the operator instructed ARTEX to deploy the backdoor. | ARTEX was a poor fit for an intruder who needs to stay unnoticed in that test. The study does not tell us whether other AI frameworks are quieter. Keeping an agent quiet over weeks remains an open problem. |
| The Vulnerability Researcher | AI can find zero-days without a researcher | A small benchmark matched the file and weakness category in 8 of 10 disclosed vulnerabilities, with 3 also matching a listed line. Separately, Provos reported a previously unreported flaw found with an open-weight workflow. | Useful assistance. The evidence does not show that researchers are replaceable. |
| The Red-Team Evaluator | AI can find what your defenses miss on its own | In the 168-run study, in a controlled, detect-only environment, ARTEX triggered about 26 alerts per compromised machine, against about 3 for the same models using a plain shell. | Useful for building attack emulations and rerunning them after each change. An unchanged framework run tests detection of that framework, not of a specific adversary. |
| The Bug Bounty Hunter | AI can scale bounty hunting | XBOW's agent topped HackerOne's US leaderboard, but staff reviewed every report, and of about 1,060 submissions 208 were duplicates and 209 informative. curl's confirmed-vulnerability rate fell below 5%, which its maintainer blames on AI slop, weaker human reports and bad faith together. | AI can help hunters find flaws. AI-generated reports can also waste reviewers' time. Validate the finding before submitting; programs need the capacity to triage. |
{.stack-table .label-columns}

AI can speed up parts of these jobs. That is not the same as operating autonomously, testing everything in scope or producing a valid finding. Human judgment, deterministic checks and limits on what agents may do still matter. These verdicts reflect the evidence as of late 2026.

## AI helps with some jobs and leaves its own traces

AI can speed up some work without making every intrusion easier to spot. For defenders, the distinction is practical: look for signs of AI-assisted activity without dropping the checks that catch quiet intrusions.

- **Speed, discovery and detection testing:** Field reports show AI can help attackers move quickly at the perimeter. AI can also help researchers find flaws and evaluators measure what defenses detect under controlled conditions. None of that establishes reliable autonomy.
- **Pentesting and bug bounties:** AI can suggest tests and draft reports. Pentesters still need to track what they covered, and bounty hunters still need to validate findings. One autonomous agent topped a bounty leaderboard, with a human reviewing every report, while AI-generated reports also helped drive curl to close its bounty program.
- **Quiet intrusions:** ARTEX generated more alerts than the plain-shell comparison in one lab study. That's a finding about ARTEX in that test, not every AI framework. Keep looking for suspicious account and host activity even when there are no AI-specific clues.

**Look for both fast and quiet intrusions.** A burst of commands can flag fast-moving activity without proving AI was involved. A quiet intrusion might instead show up as an unexpected change to an account's permissions. Don't expect to see the AI itself. Most frameworks run on the attacker's own infrastructure, so their calls to model APIs never cross your network. You may see model requests when they cross a network or endpoint you monitor. In 2025, APT28's LAMEHUG malware, which Google tracks as PROMPTSTEAL, asked a model hosted on Hugging Face for the commands to run on infected machines in Ukraine. In the s1ngularity attack the same year, malicious versions of the Nx build tool tried to make the Claude and Gemini command-line tools already installed on developers' machines list configuration and other text files, as part of a search for secrets. Even a hijacked AI tool may not show up as model traffic. In the case described under the Persistent Intruder, starting Claude Code triggered a backdoor download. The visible signs were the changed settings file and the download. Even when model calls do appear, treat them as context, not proof: legitimate tools make the same calls.

## Defend against the profiles

None of these defenses is new. AI can help attackers move faster, but the same security basics still apply. As PwnDefend put it during the NemesIIS week, the window to act has shrunk; the actions have not changed.

### Shrink what attackers can reach

- **Know what is exposed.** List every device and service reachable from the internet, including connected devices.
- **Remove what isn't needed.** Take public access away from anything that doesn't require it.
- **Patch exploited flaws first.** Put internet-facing systems and flaws known to be exploited, such as those on CISA's Known Exploited Vulnerabilities list, ahead of raw CVE counts. In the twelve months to December 2026, CISA added 372 vulnerabilities to that list. Over the same period, 123,095 CVEs were published.
- **Assume compromise if you patched late.** A patch doesn't remove an intruder or cancel stolen keys. After a flaw like NemesIIS, rotate machine keys and other secrets, revoke sessions and hunt for persistence.
- **Plan for devices that will never be fixed.** Isolate, replace or take off the internet devices past end of support, like the older Danfoss controllers.

### Fix weak and leaked credentials

- **Replace default credentials.** Assume attackers can find default passwords and easy-to-guess keys quickly.
- **Revoke exposed secrets.** Treat any key in a configuration file or binary that others can obtain as already exposed. Revoke it, and keep the replacement out of files you distribute.
- **Keep secrets away from untrusted code.** Preview builds and tests that run on outside contributions should not hold real secrets, and workflows triggered by outside contributions should never reach publishing credentials. Nx's npm token was stolen this way; it now publishes without a stored token.
- **Limit what a stolen credential can do.** Where possible, use short-lived tokens for service access and require phishing-resistant multifactor authentication, such as passkeys or security keys, for user sign-ins. Give each user and service only the permissions it needs.

### Contain and catch intruders

- **Guard developer tool settings.** Review changes to build files and to AI assistant settings and instruction files like any other code: attackers have used settings files and tried to use instruction files to trigger code execution.
- **Segment your networks.** Separate public-facing services, connected devices and critical systems. Allow only the connections each group needs, so a breach in one part doesn't open the rest.
- **Keep critical monitoring on a separate network.** Make sure alerts still reach staff if the system being monitored or its supplier's platform is compromised.
- **Control outbound traffic.** Limit what servers and devices can reach. It cuts off callbacks and data theft, and makes model calls from machines with no reason to make them stand out.
- **Watch AI tools on developer machines.** Flag an AI command-line tool started by a package install script or another unexpected program, and turn off install scripts where builds allow it.
- **Plant decoys.** Fake accounts, files or credentials that no one should touch give an early signal of a quiet intruder. Investigate every hit: legitimate secret scanners can trip them too.
- **Watch for quiet intrusions.** Investigate unusual activity from accounts and devices that normally behave predictably. Keep doing this as you add detections for AI-assisted activity.
- **Check what your defenses can see.** After a significant change to a system or security control, use your own logs to see which activity your defenses detect, which they block and what they miss. Test on representative systems, including connected devices where relevant.
- **Keep logs long enough.** Quiet intrusions are found weeks later, so keep central logs from web servers, identity systems, endpoints and edge devices for at least 90 days.
- **Keep offline or immutable backups, and test restoring them.** Ransomware crews prepare before they encrypt; backups they can reach get encrypted too.

### Make authorized testing count

- **Agree on scope.** Set clear limits with pentesters and red teams before testing starts.
- **Ask what was missed.** Ask pentesters what they didn't cover and red teams what your defenses didn't catch, which adversary they emulated and how closely. An unchanged framework run tests detection of that framework.
- **Prepare bounty programs for AI volume.** State whether automated tools are allowed, require reproducible proof, and staff triage for the volume.
- **Offer a reporting route.** Give researchers and bounty hunters a clear way to report flaws.

Defend against what attackers do, not just the tools they use.

## Where the cases and numbers come from

- Refrigerator waves: [Wikipedia overview](https://en.wikipedia.org/wiki/2026_European_refrigerator_hacks) and [Claroty's running analysis](https://www.claroty.com/blog/france-supermarket-hacks-expose-risks-of-internet-facing-refrigeration-systems); Forescout, [Cold Chain, Open Control](https://www.forescout.com/blog/cold-chain-open-control-exposed-refrigeration-systems-reveal-global-risk/) (22 October 2026; 12,976 exposed service observations across 6,017 IP addresses); news reporting by Reuters (via Medscape), Euronews and Fortune, and the Swiss National Cyber Security Centre (BACS). Danfoss timeline: [DSA-2025-03-01](https://www.danfoss.com/en/service-and-support/coordinated-vulnerability-disclosure/danfoss-security-advisories/dsa-2025-03-01) (published 24 March 2025, patch 4.2 listed at publication, credited to Tomer Goldschmidt of Claroty Team82).
- FBI: [Threat Overview of ARTEX, November 2026 flash](https://www.ic3.gov/CSA/2026/261113.pdf) (FLASH-20261113-001).
- Microsoft: [Storm-0940 using ARTEX in the ConnectWise supply chain compromise](https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/) (several attacks took under three hours from initial targeting to privileged access) and the [NemesIIS guidance of 11 December 2026](https://www.microsoft.com/en-us/security/blog/2026/12/11/critical-asp-net-iis-vulnerabilities-exploitation-mitigation-microsoft-defender-guidance/) (first command about one second after the compiler started).
- Unit 42: [Cairn field campaign](https://unit42.paloaltonetworks.com/cairn-framework-ai-autonomous-attacks/), 25 operations against at least 19 organizations.
- ARTEX campaigns and cost ranges: Check Point Research (original estimates) via SentinelOne's [ARTEX Unmasked](https://www.sentinelone.com/blog/artex-unmasked-the-rise-of-ai-powered-artex-in-cybercrime-espionage/) and [ARTEX Inside the Enterprise](https://www.sentinelone.com/blog/artex-inside-the-enterprise-less-than-the-hype-a-preview-of-whats-coming/) (with Incalmo; 168 measured three-hour runs).
- Unit 42, [Recent Trends and Tactics of Agentic AI Attacks](https://unit42.paloaltonetworks.com/autonomous-ai-agent-threat-campaigns/) (Figure 2, median command gaps of 23.9 s during manual activity and 1.4 s after agent takeover in a subset of attacks).
- Spray peak (2,900 failed logins per minute, Microsoft) and persistence cases: [ARTEX, Taken Apart](https://unlock.ul.live/artex/go) (Unsupervised Learning; gated synthesis).
- Red-team practice: Google Red Team, [The Evolving Role of the Red Team in the Era of Agentic Security](https://blog.google/security/the-evolving-role-of-the-red-team-in-the-era-of-agentic-security/) (Daniel Fabian, 13 August 2026); [TIBER-EU](https://www.ecb.europa.eu/paym/cyber-resilience/tiber-eu/html/index.en.html) (ECB); DORA threat-led penetration testing, [Regulation (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj), Article 26; MITRE CTID [Adversary Emulation Library](https://github.com/center-for-threat-informed-defense/adversary_emulation_library).
- Bug bounties: XBOW, [The Road to Top 1: How XBOW Did It](https://xbow.com/blog/top-1-how-xbow-did-it) (Nico Waisman, 24 June 2025; vendor account); Daniel Stenberg, [The end of the curl bug-bounty](https://daniel.haxx.se/blog/2026/01/26/the-end-of-the-curl-bug-bounty/) (26 January 2026).
- AI running inside the victim's environment: CERT-UA, [LAMEHUG report CERT-UA#16039](https://cert.gov.ua/article/6284730) (17 July 2025, in Ukrainian); GTIG, [Advances in Threat Actor Usage of AI Tools](https://cloud.google.com/blog/topics/threat-intelligence/threat-actor-usage-of-ai-tools) (5 November 2025; PROMPTSTEAL was the first malware Google observed querying a model in live operations); Nx, [S1ngularity postmortem](https://nx.dev/blog/s1ngularity-postmortem) (5 September 2025) and advisory [GHSA-cxm3-wv7p-598c](https://github.com/nrwl/nx/security/advisories/GHSA-cxm3-wv7p-598c).
- Defenses after patching and exploitation context: Microsoft, [Beyond patching](https://www.microsoft.com/en-us/security/blog/2026/12/11/beyond-patching-protecting-your-business-against-ai-enabled-attacks-like-artex/) (Ron Pessner, 11 December 2026; replace machine keys and secrets, patching alone does not remove access); PwnDefend, [The world is not ending](https://www.pwndefend.com/2026/12/18/the-world-is-not-ending/) (18 December 2026; 372 KEV additions against 123,095 CVEs in twelve months, 90-day log retention, offline backups).
- NVISO: [ARTEX leads to persistent ZQAgent backdoor](https://blog.nviso.eu/2026/11/23/artex-fog0003-zqagent-backdoor/).
- Open-weight run: Renzon Cruz, [Inside Mizan Chain](https://www.agenticir.si/research/artex-vs-mizan-chain), one ARTEX simulation on a self-hosted open-weight DeepSeek build.
- CVE-Zero held-out runs: [T3MP3ST](https://github.com/elder-plinius/T3MP3ST) `bench/` artifacts; the project's own verification script re-derives its score, and it does not check exact line matches.
- Provos's 18-year-old flaw: [Finding Zero-Days with Any Model](https://www.provos.org/p/finding-zero-days-with-any-model/).
- NemesIIS worm: the 15 December 2026 update to Microsoft's [NemesIIS guidance](https://www.microsoft.com/en-us/security/blog/2026/12/11/critical-asp-net-iis-vulnerabilities-exploitation-mitigation-microsoft-defender-guidance/).
- Fork pull request campaign: SafeDep reported first, [Fork Pull Requests Stole Gemini CLI's API Key](https://safedep.io/blog/fork-pull-request-secret-theft-gemini-cli-supabase) (19 December 2026); OX Security follow-up analysis, [Fork Pull Requests Stole Build Secrets](https://www.ox.security/blog/fork-pull-requests-build-secrets-aws-credentials/) (19 December 2026).
- MIDNIGHT NEPTUNE and SOMBERMEME: GTIG, [Agentic Threat Activity Crosses a Significant Threshold](https://cloud.google.com/blog/topics/threat-intelligence/agentic-threat-activity-crosses-a-significant-threshold) (16 November 2026).
- Coverage-complete limitation and the CyberRadix successor (design aimed at the limitation, benchmarks on goals reached, time and tokens, implementation withheld): the Cairn author's own argument, [From Cairn to ARTEX](https://le1xia0.substack.com/p/from-cairn-to-artex-i-built-the-paradigmnow) (le1xia0, Substack).
