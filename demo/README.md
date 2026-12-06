# Demo branch only

This folder and everything in the last commit on `preview` exist only for the
test site at https://alexjordan06.github.io/ktp_pledge_project_PledgingSection/.

- To ship the Pledging section, merge **`pledging-section`**, never `preview`.
- To refresh the demo after changing `pledging-section`:
  `git checkout -B preview pledging-section && git checkout <old preview> -- demo && python3 demo/make_demo.py && git add -A && git commit -m "Demo-only changes" && git push -f origin preview`
