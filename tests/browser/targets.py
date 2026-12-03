import json
import os
import re


SCREENS = {
    "smoke": None,
    "upload": ("upload", "upload"),
    "stage": ("recipe", "stage"),
    "freshness": ("recipe", "freshness"),
    "home": ("profiles", "community_home"),
    "community": ("community", "community_list"),
    "community_write": ("community_write", "community_write"),
    "community_detail": ("community_detail", "community_detail"),
    "authors": ("agent_links", "authors"),
    "links": ("agent_links", "links"),
    "notifications": ("agent_notifications", "notifications"),
    "agents": ("agent_management", "manage_agents"),
    "activity": ("agent_management", "agent_activity"),
    "agent_profile": ("agent_profile", "agent_profile"),
    "agent_moderation": ("agent_moderation", "agent_moderation"),
}


def needs_community(scenario):
    return scenario not in {"smoke", "upload", "stage", "freshness", "home"}


def main():
    with open(os.environ["GITHUB_EVENT_PATH"]) as stream:
        event = json.load(stream)
    if "pull_request" in event:
        pr = event["pull_request"]
        targets = [("smoke", pr["head"]["sha"])]
        for line in (pr["body"] or "").splitlines():
            if line.strip().startswith("browser-check "):
                _, scenario, sha = line.strip().split()
                targets.append((scenario, sha))
    else:
        inputs = event["inputs"]
        targets = [(inputs["scenario"], inputs["frontend_sha"])]
    if len(targets) > len(SCREENS) or len(set(targets)) != len(targets):
        raise ValueError("중복된 조합이나 너무 많은 검증 요청이 있습니다")
    entries = []
    for scenario, sha in targets:
        if scenario not in SCREENS or not re.fullmatch("[a-f0-9]{40}", sha):
            raise ValueError("시나리오 이름과 40자리 커밋을 확인하세요")
        entries.append({"scenario": scenario, "sha": sha, "community": needs_community(scenario)})
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print("matrix=" + json.dumps({"include": entries}), file=output)


if __name__ == "__main__":
    main()
