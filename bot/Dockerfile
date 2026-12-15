FROM python:3.12-slim
RUN mkdir /data && chown 10001:10001 /data
COPY main.py entrypoint.py banner.png /app/
ENV BOT_DB=/data/reminders.sqlite3
CMD ["python","-u","/app/entrypoint.py"]
