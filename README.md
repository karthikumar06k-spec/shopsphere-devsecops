# ShopSphere — DevSecOps Microservices Master Project

A teaching/lab project: React/Vite frontend, Express API gateway, product and order services, PostgreSQL, Jenkins CI/CD, SonarQube, Trivy, Docker, Kubernetes.

## Architecture and lab assumptions
- EC2-1: Jenkins controller + SonarQube + SonarQube PostgreSQL. Recommended Ubuntu 24.04, 4 vCPU/8 GiB RAM, 30+ GiB disk.
- EC2-2: single-node Kubernetes (control-plane + worker) + Jenkins SSH agent. Recommended Ubuntu 24.04, 4 vCPU/8 GiB RAM, 40+ GiB disk.
- This is a lab topology, not HA/production. A single Kubernetes node is a single point of failure.
- Use a GitHub repository and AWS ECR. Configure AWS credentials securely in Jenkins; never commit secrets.

## Application
- Frontend: React shopping UI, catalogue, cart and checkout.
- API gateway: routes `/api/products`, `/api/orders`, `/health`.
- Product service: product catalogue API.
- Order service: creates and lists orders; persists to PostgreSQL.
- PostgreSQL: persistent order storage. Product catalogue is seeded in service memory for this teaching project.

## Quick local run
Requirements: Docker Engine + Compose plugin.
```bash
docker compose up --build
```
Open http://localhost:8080. API health: http://localhost:8080/api/health

## Repository setup
1. Create an ECR repository for each image: `shopsphere-frontend`, `shopsphere-gateway`, `shopsphere-product`, `shopsphere-order`.
2. Push this repository to GitHub.
3. Create Jenkins credentials:
   - `aws-ecr-credentials` (AWS Credentials type, with ECR push permissions)
   - `github-token` (Secret text, only if using private repo / API status)
   - `kubeconfig` (Secret file containing the deployment user's kubeconfig for EC2-2)
4. Configure Jenkins tools/plugins as described in `docs/SETUP.md` (create docs folder as needed; see below).
5. Set Jenkins job pipeline script path to `Jenkinsfile` and enable GitHub hook trigger.
6. Set the GitHub webhook URL to `http://EC2_1_PUBLIC_IP:8080/github-webhook/`, content type `application/json`, event: push.
7. Set Jenkins global environment variables or job parameters: `AWS_REGION`, `AWS_ACCOUNT_ID`, `ECR_REGISTRY`, `K8S_NAMESPACE`.
8. Configure EC2-2 as a Jenkins SSH agent with label `k8s-agent`. Agent needs Docker, AWS CLI v2, kubectl and access to the Kubernetes cluster.

## Pipeline stages
Checkout → npm install/test → SonarQube analysis + Quality Gate → Trivy filesystem scan → Docker build → Trivy image scan → ECR push → Kubernetes deploy → rollout verification.

## Kubernetes deployment
The pipeline applies `k8s/` resources. It substitutes image tags using `kubectl set image`, so update image names in `Jenkinsfile` if your ECR repo names differ. For initial/manual deployment, build and push images, edit `k8s/00-config.yaml` image references, then:
```bash
kubectl apply -f k8s/
kubectl -n shopsphere get pods,svc,ingress
```

## Security notes
- Do not expose Jenkins (8080), SonarQube (9000), Kubernetes API (6443), PostgreSQL (5432), or SSH to the whole internet. Restrict inbound rules to your IP / required sources.
- For the lab, use a TLS-enabled Ingress or port-forward. Do not use `NodePort` exposed publicly as a production pattern.
- The sample uses a Kubernetes Secret with a clearly marked demo password. Replace it before use; use AWS Secrets Manager/External Secrets for production.
- Trivy findings are archived as reports. This starter pipeline does not fail on every vulnerability by default; change `--exit-code 1` and severity thresholds to enforce policy.
- SonarQube Community Edition provides code-quality analysis; do not describe it as a full commercial SAST suite. Trivy adds dependency/image vulnerability scanning.

See `docs/SETUP.md` for detailed build and teaching sequence.
