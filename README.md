# Rosetta Neurons blog

Long-form, interactive write-up of *Neuron Populations Exhibit Divergent Selectivity with Scale* (Dravid, Bahri, Efros, Gandelsman; NeurIPS 2026). Paper: https://arxiv.org/abs/2606.03990 · Code: https://github.com/avdravid/rosetta-neuron-scaling

Live at https://avdravid.github.io/rosetta-neuron-scaling-blog/ (deployed by `.github/workflows/deploy.yml` on every push to `main`).

## Build

Requires Python 3 and [pandoc](https://pandoc.org/installing.html).

```bash
python build.py          # writes build/
python dev-server.py     # local preview with auto-reload
```

## Credits

The static-site generator (`ssg/`, `templates/`, `static/css`, `static/widgets`) is adapted, with permission from Eric J. Michaud and Jamie Simon, from the [Learning Mechanics](https://learningmechanics.pub) site, whose style files are in turn adapted from the [Distill template](https://github.com/distillpub/template) (Apache-2.0). Third-party services (analytics, comments, newsletter) are off by default; see `ssg/config.py`.
