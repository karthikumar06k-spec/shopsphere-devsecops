pipeline {
  agent { label 'k8s-agent' }

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
    timeout(time: 45, unit: 'MINUTES')
  }

  environment {
    K8S_NAMESPACE = 'shopsphere'
    SONAR_PROJECT_KEY = 'shopsphere'
    IMAGE_TAG = 'pending'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          env.IMAGE_TAG = sh(
            script: 'git rev-parse --short=7 HEAD',
            returnStdout: true
          ).trim()
        }
        echo "Building ShopSphere commit ${IMAGE_TAG}"
      }
    }

    stage('Install, Test and Frontend Build') {
      steps {
        sh '''
          set -eu

          echo "Installing all npm workspace dependencies"
          npm install

          echo "Running tests for all four workspaces"
          npm run test --workspaces --if-present

          echo "Building the frontend with Vite"
          npm run build --workspace=frontend
        '''
      }
    }

    stage('SonarQube Analysis') {
      steps {
        script {
          def scannerHome = tool 'SonarScanner'
          withSonarQubeEnv('SonarQube') {
            sh """
              set -eu
              "${scannerHome}/bin/sonar-scanner" \
                -Dsonar.projectKey=${SONAR_PROJECT_KEY} \
                -Dsonar.projectName=ShopSphere \
                -Dsonar.sources=frontend,api-gateway,product-service,order-service \
                -Dsonar.exclusions=**/node_modules/**,**/dist/** \
                -Dsonar.sourceEncoding=UTF-8
            """
          }
        }
      }
    }

    stage('Quality Gate') {
      steps {
        timeout(time: 5, unit: 'MINUTES') {
          waitForQualityGate abortPipeline: true
        }
      }
    }

    stage('Trivy Filesystem Scan') {
      steps {
        sh '''
          set -eu
          trivy fs \
            --scanners vuln,secret,misconfig \
            --severity HIGH,CRITICAL \
            --exit-code 0 \
            --format table \
            --output trivy-fs.txt .
          cat trivy-fs.txt
        '''
      }
      post {
        always {
          archiveArtifacts artifacts: 'trivy-fs.txt', allowEmptyArchive: true
        }
      }
    }

    stage('Build Local Images') {
      steps {
        sh '''
          set -eu

          docker build -t shopsphere-frontend:${IMAGE_TAG} ./frontend
          docker tag shopsphere-frontend:${IMAGE_TAG} shopsphere-frontend:latest

          docker build -t shopsphere-gateway:${IMAGE_TAG} ./api-gateway
          docker tag shopsphere-gateway:${IMAGE_TAG} shopsphere-gateway:latest

          docker build -t shopsphere-product:${IMAGE_TAG} ./product-service
          docker tag shopsphere-product:${IMAGE_TAG} shopsphere-product:latest

          docker build -t shopsphere-order:${IMAGE_TAG} ./order-service
          docker tag shopsphere-order:${IMAGE_TAG} shopsphere-order:latest

          docker images
        '''
      }
    }

    stage('Trivy Image Scan') {
      steps {
        sh '''
          set -eu

          for image in shopsphere-frontend shopsphere-gateway shopsphere-product shopsphere-order; do
            trivy image \
              --scanners vuln,secret \
              --severity HIGH,CRITICAL \
              --exit-code 0 \
              --format table \
              --output trivy-${image}.txt \
              ${image}:${IMAGE_TAG}

            cat trivy-${image}.txt
          done
        '''
      }
      post {
        always {
          archiveArtifacts artifacts: 'trivy-shopsphere-*.txt', allowEmptyArchive: true
        }
      }
    }

    stage('Import Images into Containerd') {
      steps {
        sh '''
          set -eu

          for image in shopsphere-frontend shopsphere-gateway shopsphere-product shopsphere-order; do
            echo "Importing $image into containerd"

            docker save -o /tmp/${image}.tar \
              ${image}:${IMAGE_TAG} ${image}:latest

            sudo -n ctr -n k8s.io images import /tmp/${image}.tar

            rm -f /tmp/${image}.tar
          done

          sudo -n ctr -n k8s.io images ls
        '''
      }
    }

    stage('Deploy to Kubernetes') {
      steps {
        sh '''
          set -eu

          echo "Checking PostgreSQL image in containerd"
          sudo -n ctr -n k8s.io images ls | grep 'docker.io/library/postgres:16-alpine'

          kubectl apply -f k8s/00-config.yaml
          kubectl apply -f k8s/10-database.yaml

          kubectl -n ${K8S_NAMESPACE} rollout status deployment/postgres --timeout=180s

          kubectl apply -f k8s/20-services.yaml
          kubectl apply -f k8s/30-frontend.yaml

          kubectl -n ${K8S_NAMESPACE} set image deployment/frontend \
            frontend=shopsphere-frontend:${IMAGE_TAG}

          kubectl -n ${K8S_NAMESPACE} set image deployment/api-gateway \
            api-gateway=shopsphere-gateway:${IMAGE_TAG}

          kubectl -n ${K8S_NAMESPACE} set image deployment/product-service \
            product-service=shopsphere-product:${IMAGE_TAG}

          kubectl -n ${K8S_NAMESPACE} set image deployment/order-service \
            order-service=shopsphere-order:${IMAGE_TAG}

          kubectl -n ${K8S_NAMESPACE} rollout status deployment/frontend --timeout=180s
          kubectl -n ${K8S_NAMESPACE} rollout status deployment/api-gateway --timeout=180s
          kubectl -n ${K8S_NAMESPACE} rollout status deployment/product-service --timeout=180s
          kubectl -n ${K8S_NAMESPACE} rollout status deployment/order-service --timeout=180s

          kubectl get pods -n ${K8S_NAMESPACE} -o wide
          kubectl get services -n ${K8S_NAMESPACE}
        '''
      }
    }
  }

  post {
    success {
      echo "ShopSphere ${IMAGE_TAG} deployed successfully."
    }
    failure {
      echo 'Pipeline failed. Review the stage logs and Kubernetes rollout status.'
    }
  }
}
