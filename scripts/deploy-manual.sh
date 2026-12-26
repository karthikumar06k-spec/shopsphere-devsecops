#!/usr/bin/env bash
set -euo pipefail
: "${AWS_REGION:?Set AWS_REGION}"
: "${AWS_ACCOUNT_ID:?Set AWS_ACCOUNT_ID}"
REGISTRY="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
TAG="${1:-manual-$(date +%Y%m%d%H%M%S)}"
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY"
for pair in 'frontend:frontend' 'gateway:api-gateway' 'product:product-service' 'order:order-service'; do
  image="${pair%%:*}"; dir="${pair##*:}"
  docker build -t "$REGISTRY/shopsphere-$image:$TAG" "./$dir"
  docker push "$REGISTRY/shopsphere-$image:$TAG"
done
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/config}"
kubectl apply -f k8s/
kubectl -n shopsphere set image deployment/frontend frontend="$REGISTRY/shopsphere-frontend:$TAG"
kubectl -n shopsphere set image deployment/api-gateway api-gateway="$REGISTRY/shopsphere-gateway:$TAG"
kubectl -n shopsphere set image deployment/product-service product-service="$REGISTRY/shopsphere-product:$TAG"
kubectl -n shopsphere set image deployment/order-service order-service="$REGISTRY/shopsphere-order:$TAG"
kubectl -n shopsphere rollout status deployment/frontend --timeout=180s
