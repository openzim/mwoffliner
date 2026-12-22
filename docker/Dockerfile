FROM redis:7 AS redis

FROM node:26-bookworm
LABEL org.opencontainers.image.source=https://github.com/openzim/mwoffliner

COPY --from=redis /usr/local/bin/redis-* /usr/local/bin/
RUN redis-cli --version
RUN redis-server --version

COPY docker/node_redis-entrypoint.sh /usr/local/bin/

# Configure launch environment
WORKDIR /
RUN mv /root/.bashrc /root/.old-bashrc
COPY docker/.custom-bashrc /root/.bashrc

ENV REDIS=/dev/shm/redis.sock
# Takes precedence over the npm shim in /usr/local/bin, /usr/local/sbin comes first in PATH
COPY docker/mwoffliner.sh /usr/local/sbin/mwoffliner
RUN chmod +x /usr/local/sbin/mwoffliner

# Install dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    make g++ curl git && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Install mwoffliner
WORKDIR /tmp/mwoffliner
COPY *.json ./
COPY dev dev
RUN mkdir src && \
    # create fake cli.ts so that install can complete
    printf '#!/usr/bin/env -S node' > src/cli.ts
RUN npm i
COPY src src
COPY res res
COPY translation translation
COPY extensions extensions
COPY index.js .
RUN npm i
RUN npm i -g .


# Configure launch environment
WORKDIR /
RUN mv /root/.bashrc /root/.old-bashrc
COPY docker/.custom-bashrc /root/.bashrc

ENTRYPOINT ["node_redis-entrypoint.sh"]

CMD ["mwoffliner"]
