"""Prepare a newly mounted Railway volume, then run polling unprivileged."""
import os
import sys

if os.geteuid()==0:
    os.chown("/data",10001,10001)
    os.setgroups([])
    os.setgid(10001)
    os.setuid(10001)
os.execv(sys.executable,[sys.executable,"-u","/app/main.py"])
