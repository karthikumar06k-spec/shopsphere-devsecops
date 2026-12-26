pipeline {
  agent { label 'k8s-agent' }
  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
    timeout(time: 45, unit: 'MINUTES')
  }
  environment {
    AWS_REGION = 'ap-south-1'                 // CHANGE to your region
    AWS_ACCOUNT_ID = '123456789012'           // CHANGE to your AWS account ID
    ECR_REGISTRY = "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
    K8S_NAMESPACE = 'shopsphere'
    SONAR_PROJECT_KEY = 'shopsphere'
    IMAGE_TAG = 'pending'
  }
  stages {
    stage('Checkout') { steps { checkout scm; script { env.IMAGE_TAG = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim() } } }
    stage('Install and Test') {
      steps {
        sh '''
          set -eu
          for d in frontend api-gateway product-service order-service; do
            (cd "$d" && npm install && npm test)
          done
        '''
      }
    }
    stage('SonarQube Analysis') {
      steps {
        withSonarQubeEnv('sonarqube') {
          sh '''
            sonar-scanner \
              -Dsonar.projectKey=${SONAR_PROJECT_KEY} \
              -Dsonar.projectName=ShopSphere \
              -Dsonar.sources=frontend/src,api-gateway,product-service,order-service \
              -Dsonar.exclusions=**/node_modules/**,**/dist/** \
              -Dsonar.sourceEncoding=UTF-8
          '''
        }
      }
    }
    stage('Quality Gate') {
      steps { timeout(time: 5, unit: 'MINUTES') { waitForQualityGate abortPipeline: true } }
    }
    stage('Trivy Filesystem Scan') {
      steps {
        sh '''
          set -eu
          trivy fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --exit-code 0 --format table --output trivy-fs.txt .
          cat trivy-fs.txt
        '''
      }
      post { always { archiveArtifacts artifacts: 'trivy-fs.txt', allowEmptyArchive: true } }
    }
    stage('Build Images') {
      steps {
        sh '''
          set -eu
          docker build -t ${ECR_REGISTRY}/shopsphere-frontend:${IMAGE_TAG} ./frontend
          docker build -t ${ECR_REGISTRY}/shopsphere-gateway:${IMAGE_TAG} ./api-gateway
          docker build -t ${ECR_REGISTRY}/shopsphere-product:${IMAGE_TAG} ./product-service
          docker build -t ${ECR_REGISTRY}/shopsphere-order:${IMAGE_TAG} ./order-service
        '''
      }
    }
    stage('Trivy Image Scan') {
      steps {
        sh '''
          set -eu
          for image in shopsphere-frontend shopsphere-gateway shopsphere-product shopsphere-order; do
            trivy image --scanners vuln,secret --severity HIGH,CRITICAL --exit-code 0 --format table --output trivy-${image}.txt ${ECR_REGISTRY}/${image}:${IMAGE_TAG}
            cat trivy-${image}.txt
          done
        '''
      }
      post { always { archiveArtifacts artifacts: 'trivy-*.txt', allowEmptyArchive: true } }
    }
    stage('Push to Amazon ECR') {
      steps {
        withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: 'aws-ecr-credentials']]) {
          sh '''
            set -eu
            aws ecr get-login-password --region ${AWS_REGION} | docker login --username AWS --password-stdin ${ECR_REGISTRY}
            for image in shopsphere-frontend shopsphere-gateway shopsphere-product shopsphere-order; do
              docker push ${ECR_REGISTRY}/${image}:${IMAGE_TAG}
            done
          '''
        }
      }
    }
    stage('Deploy to Kubernetes') {
      steps {
        withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG_FILE')]) {
          sh '''
            set -eu
            export KUBECONFIG="$KUBECONFIG_FILE"
            kubectl apply -f k8s/00-config.yaml
            kubectl apply -f k8s/10-database.yaml
            kubectl apply -f k8s/20-services.yaml
            kubectl apply -f k8s/30-frontend.yaml
            kubectl -n ${K8S_NAMESPACE} set image deployment/frontend frontend=${ECR_REGISTRY}/shopsphere-frontend:${IMAGE_TAG}
            kubectl -n ${K8S_NAMESPACE} set image deployment/api-gateway api-gateway=${ECR_REGISTRY}/shopsphere-gateway:${IMAGE_TAG}
            kubectl -n ${K8S_NAMESPACE} set image deployment/product-service product-service=${ECR_REGISTRY}/shopsphere-product:${IMAGE_TAG}
            kubectl -n ${K8S_NAMESPACE} set image deployment/order-service order-service=${ECR_REGISTRY}/shopsphere-order:${IMAGE_TAG}
            kubectl -n ${K8S_NAMESPACE} rollout status deployment/frontend --timeout=180s
            kubectl -n ${K8S_NAMESPACE} rollout status deployment/api-gateway --timeout=180s
            kubectl -n ${K8S_NAMESPACE} rollout status deployment/product-service --timeout=180s
            kubectl -n ${K8S_NAMESPACE} rollout status deployment/order-service --timeout=180s
          '''
        }
      }
    }
  }
  post {
    success { echo "ShopSphere ${IMAGE_TAG} deployed successfully." }
    failure { echo 'Pipeline failed. Review the stage logs; if deployment changed, inspect rollout status and roll back if needed.' }
    always { sh 'docker image prune -f || true' }
  }
}
