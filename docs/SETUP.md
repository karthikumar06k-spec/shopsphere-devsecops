# Setup and teaching runbook

## 1. AWS networking
Create two Ubuntu 24.04 EC2 instances in the same VPC/subnet where possible. Use key-pair SSH access. Suggested inbound rules:

### EC2-1 (CI server)
- TCP 22: your admin IP only.
- TCP 8080: your admin IP and GitHub webhook source ranges (or use a secured webhook relay/reverse proxy).
- TCP 9000: your admin IP only (SonarQube UI).

### EC2-2 (Kubernetes lab)
- TCP 22: EC2-1 private IP and your admin IP.
- TCP 6443: EC2-1 private IP only (Kubernetes API for remote deployment).
- TCP 30080: your admin IP only for lab access to the frontend NodePort.
- Allow required node-to-node traffic locally. Single-node lab has no second worker.

Do not expose database ports. Configure swap off for Kubernetes. Ensure at least 40 GiB disk on EC2-2.

## 2. EC2-1: Jenkins + SonarQube
Install Docker Engine and Compose plugin using Docker's official Ubuntu instructions. Then create `/opt/ci/compose.yaml`:

```yaml
services:
  jenkins:
    image: jenkins/jenkins:lts-jdk17
    container_name: jenkins
    restart: unless-stopped
    user: root
    ports: ["8080:8080", "50000:50000"]
    volumes:
      - jenkins_home:/var/jenkins_home
      - /var/run/docker.sock:/var/run/docker.sock
  sonarqube-db:
    image: postgres:16
    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: CHANGE_ME_DB_PASSWORD
      POSTGRES_DB: sonar
    volumes: ["sonar_db:/var/lib/postgresql/data"]
    restart: unless-stopped
  sonarqube:
    image: sonarqube:community
    depends_on: [sonarqube-db]
    ports: ["9000:9000"]
    environment:
      SONAR_JDBC_URL: jdbc:postgresql://sonarqube-db:5432/sonar
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: CHANGE_ME_DB_PASSWORD
    volumes: ["sonar_data:/opt/sonarqube/data", "sonar_extensions:/opt/sonarqube/extensions"]
    restart: unless-stopped
volumes:
  jenkins_home:
  sonar_db:
  sonar_data:
  sonar_extensions:
```

Change both database password occurrences. Start with `docker compose up -d`; retrieve initial Jenkins password using `docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword`. Complete setup wizard. Install plugins: Pipeline, Git, GitHub, SSH Build Agents, Credentials Binding, AWS Credentials, SonarQube Scanner, HTML Publisher, JUnit, Docker Pipeline (optional). Configure SonarQube server at `http://SONAR_PRIVATE_IP:9000` with token credential ID `sonar-token`. Configure webhook in SonarQube: `http://JENKINS_PRIVATE_IP:8080/sonarqube-webhook/`.

For Docker CLI access from a Jenkins container, install Docker CLI in a derived Jenkins image and ensure the container user has socket access. Mounting the host Docker socket is powerful (effectively host root); this is acceptable only in an isolated lab. Safer production builds use isolated agents/build services.

## 3. EC2-2: Kubernetes single-node lab
Use a supported Kubernetes installation method such as kubeadm following the official Kubernetes documentation for your chosen version and containerd runtime. Ensure:
- swap disabled;
- containerd configured with `SystemdCgroup = true`;
- kubelet and kubeadm installed from the official pkgs.k8s.io repository;
- control plane initialized with a reachable private advertise address and a pod CIDR compatible with your VPC (for example `10.244.0.0/16` only if it does not overlap);
- install a CNI plugin (Calico or Flannel);
- for a single-node lab, remove the control-plane taint: `kubectl taint nodes --all node-role.kubernetes.io/control-plane-`.

Install kubectl and AWS CLI v2. Create a dedicated deployment identity/RBAC in a real environment; for a lab you can provide a kubeconfig to Jenkins, but protect it as a secret file credential. Copy kubeconfig and change the API server address from `127.0.0.1` to EC2-2's private IP if Jenkins connects remotely. Restrict port 6443 to EC2-1 private IP.

## 4. Jenkins agent
Create a dedicated Linux user `jenkins` on EC2-2. Install Java 17, Docker Engine/CLI, AWS CLI v2, kubectl, git, Node.js 20 and Trivy. Add the agent user to the docker group (understand this grants root-equivalent host control). Install the Trivy binary and SonarScanner CLI on the agent (or configure the Jenkins SonarQube Scanner tool and invoke it from the pipeline). In Jenkins: Manage Jenkins → Nodes → New Node → Permanent Agent; name `k8s-agent`, remote root `/home/jenkins/agent`, label `k8s-agent`, launch via SSH. Add EC2-2 SSH private key as Jenkins credential and verify agent online.

## 5. SonarQube
Create a project key `shopsphere`. Generate a project analysis token and store it in Jenkins as Secret Text credential ID `sonar-token`. Set SonarQube webhook to Jenkins `/sonarqube-webhook/`. Configure Jenkins SonarQube server name `sonarqube` and scanner tool if required by plugin.

## 6. ECR
Create four ECR repositories in the same AWS region. Give the Jenkins agent IAM role/user only the required ECR permissions and cluster deployment permissions. Prefer EC2 instance profile roles over static access keys. Set Jenkins environment variables:
- `AWS_REGION` e.g. `ap-south-1`
- `AWS_ACCOUNT_ID` your 12-digit account ID
- `ECR_REGISTRY` = `<account>.dkr.ecr.<region>.amazonaws.com`
- `K8S_NAMESPACE` = `shopsphere`

The agent needs permission for ECR login/push and permission to apply/update the namespace resources on EC2-2.

## 7. GitHub webhook
In GitHub repository → Settings → Webhooks → Add webhook:
- Payload URL: `http://EC2_1_PUBLIC_IP:8080/github-webhook/`
- Content type: `application/json`
- Events: Just the push event
- Active: enabled
In Jenkins job configuration enable “GitHub hook trigger for GITScm polling”. For a public-facing Jenkins controller, use HTTPS, authentication, IP allowlisting and a reverse proxy; do not leave an unauthenticated Jenkins endpoint exposed.

## 8. Run and verify
Push to `main`; webhook starts pipeline. Verify:
- Jenkins console output and archived Trivy reports;
- SonarQube project analysis and Quality Gate;
- ECR images with commit SHA tags;
- `kubectl -n shopsphere get pods,svc`;
- `kubectl -n shopsphere rollout status deployment/frontend` (and other deployments);
- open `http://EC2_2_PUBLIC_IP:30080` if NodePort is allowed from your admin IP.

## 9. Suggested teaching sequence
1. Application architecture and REST APIs.
2. Git branching, commits and webhook.
3. Dockerfiles, layers, multi-stage builds and local Compose.
4. Jenkins controller vs agent; credentials and declarative pipeline.
5. Unit tests and SonarQube Quality Gate.
6. Trivy filesystem/dependency/image scans and remediation.
7. ECR authentication, tagging and push.
8. Kubernetes namespace, deployments, services, configmaps, secrets and probes.
9. Pipeline-driven deployment, rolling updates and rollback.
10. Prometheus/Grafana and logging extension.

## 10. Troubleshooting commands
```bash
kubectl get nodes -o wide
kubectl -n shopsphere get all
kubectl -n shopsphere describe pod POD_NAME
kubectl -n shopsphere logs deploy/order-service --tail=100
kubectl -n shopsphere rollout history deployment/frontend
kubectl -n shopsphere rollout undo deployment/frontend
aws sts get-caller-identity
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR_REGISTRY"
```
