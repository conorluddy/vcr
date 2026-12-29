"""A wrong input: the same map with prettymapp's latitude correction undone."""

import sys

import subject
from prettymapp.plotting import Plot

area = subject.get_aoi(coordinates=subject.HERE, radius=500, rectangular=True)
plot = Plot(subject.get_osm_geometries_from_xml(sys.argv[1], aoi=area), area.bounds, subject.NIGHT, bg_shape=None, credits=False, dpi=100)
plot.ax.set_aspect(1)
subject.save(plot.plot_all(), sys.argv[2], facecolor=subject.GROUND)
