FROM gcc:13-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends coreutils time \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace

COPY run_c.sh /runner/run_c.sh
RUN chmod +x /runner/run_c.sh \
    && useradd -m -u 10001 -s /usr/sbin/nologin sandbox \
    && chown -R sandbox:sandbox /workspace /runner

USER sandbox
