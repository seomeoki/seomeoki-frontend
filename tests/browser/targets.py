import json
import os
import re


def main():
    with open(os.environ["GITHUB_EVENT_PATH"]) as stream:
        event = json.load(stream)
    allowed = {"smoke", "upload", "stage", "freshness", "home", "result-link"}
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
    if len(targets) > 5 or len(set(targets)) != len(targets):
        raise ValueError("중복 없이 최대 다섯 조합을 지정하세요")
    entries = []
    for scenario, sha in targets:
        if scenario not in allowed or not re.fullmatch("[a-f0-9]{40}", sha):
            raise ValueError("시나리오 이름과 40자리 커밋을 확인하세요")
        entries.append({"scenario": scenario, "sha": sha})
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print("matrix=" + json.dumps({"include": entries}), file=output)


if __name__ == "__main__":
    main()
