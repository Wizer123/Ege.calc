FROM python:3.12-slim
RUN mkdir /data && chown 10001:10001 /data
COPY main.py /app/main.py
USER 10001
ENV BOT_DB=/data/reminders.sqlite3
VOLUME /data
CMD ["python","-u","/app/main.py"]
