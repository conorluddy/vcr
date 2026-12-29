"""Write a random melody. Usage: seeded.py SEED OUT.mid"""
import sys

from compose import render, write
from traps import seeded

write(render([(seeded(int(sys.argv[1])), None)])[0], sys.argv[2])
