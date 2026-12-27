# robbdempsey.com

A dependency-free static site, built from `data/career.json`, that presents Robb Dempsey's AI engineering work to people, search engines and agents.

## Language

**Dev deploy**:
A manually triggered deploy of any chosen branch to the dev environment, independent of **Prod deploy**.
_Avoid_: Preview, staging deploy

**Prod deploy**:
The build of a commit on `main`, deployed to prod after approval, started when a merge lands on `main`.
_Avoid_: Release, publish

**Promotion**:
The step from merged work to **Prod deploy**: the merge commit is rebuilt and deployed, not the artifact verified in a **Dev deploy**.
_Avoid_: Release, rollout

**Deploy tag**:
A `YYYYMMDD-<sha>` git tag placed on the commit of each **Prod deploy**, with a GitHub release listing the merged PRs.
_Avoid_: Version, release number
